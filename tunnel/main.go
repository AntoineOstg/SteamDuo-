// Tunnel SteamDuo : rejoint ton réseau Tailscale sans droits administrateur et
// ne transmet à la Deck que les ports de SteamDuo. Tout autre port est refusé :
// la page d'administration de Sunshine, par exemple, reste invisible.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"io"
	"log"
	"net"
	"net/netip"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"sync"
	"syscall"
	"time"

	"tailscale.com/envknob"
	"tailscale.com/ipn"
	"tailscale.com/tsnet"
)

const (
	silenceMax = 2 * time.Minute // un échange UDP muet est oublié
	clientsMax = 64              // échanges UDP simultanés par port
)

// etat est lu par steamduo.sh.
type etat struct {
	Etat    string `json:"etat"`
	Adresse string `json:"adresse,omitempty"`
	Lien    string `json:"lien,omitempty"`
}

func main() {
	dossier := flag.String("dossier", "", "dossier privé du tunnel")
	nom := flag.String("nom", "steamduo", "nom de la Deck dans Tailscale")
	https := flag.Int("https", 8443, "port HTTPS")
	certificat := flag.Int("certificat", 8124, "port de remise du certificat")
	udpMin := flag.Int("udp-min", 47800, "premier port vidéo")
	udpMax := flag.Int("udp-max", 47809, "dernier port vidéo")
	coordination := flag.String("coordination", "", "autre serveur de coordination (essais)")
	oublier := flag.Bool("oublier", false, "déconnecte la Deck de Tailscale, puis s'arrête")
	flag.Parse()
	if *dossier == "" {
		log.Fatal("il manque -dossier")
	}
	// Aucun journal n'est envoyé à Tailscale.
	envknob.SetNoLogsNoSupport()
	// La box n'est jamais sollicitée pour ouvrir un port (UPnP, NAT-PMP, PCP).
	envknob.Setenv("TS_DISABLE_PORTMAPPER", "1")
	ctx, fin := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM, syscall.SIGHUP)
	defer fin()

	s := &tsnet.Server{
		Dir: filepath.Join(*dossier, "tailscale"), Hostname: *nom, ControlURL: *coordination,
		Logf: func(string, ...any) {}, UserLogf: func(string, ...any) {},
	}
	if err := os.MkdirAll(s.Dir, 0o700); err != nil {
		log.Fatal(err)
	}
	if err := s.Start(); err != nil {
		log.Fatal("démarrage impossible : ", err)
	}
	defer s.Close()
	local, err := s.LocalClient()
	if err != nil {
		log.Fatal(err)
	}
	if *oublier {
		c, stop := context.WithTimeout(ctx, 15*time.Second)
		defer stop()
		if err := local.Logout(c); err != nil {
			log.Print("déconnexion : ", err)
			s.Close()
			os.Exit(1)
		}
		return
	}

	fichier := filepath.Join(*dossier, "etat.json")
	defer os.Remove(fichier)
	var dernier etat
	var ouvert netip.Addr
	demande := false
	for {
		if st, err := local.Status(ctx); err == nil {
			e := etat{Etat: st.BackendState}
			switch st.BackendState {
			case ipn.Running.String():
				demande = false
				ip, _ := s.TailscaleIPs()
				if ip.IsValid() {
					e.Adresse = ip.String()
					if !ouvert.IsValid() {
						if err := ouvrir(ctx, s, ip, []int{*https, *certificat}, *udpMin, *udpMax); err != nil {
							log.Print("ouverture des ports : ", err)
							s.Close()
							os.Exit(1)
						}
						ouvert = ip
					} else if ip != ouvert {
						// Autre compte ou adresse changée : on repart de zéro.
						log.Print("l'adresse Tailscale a changé")
						s.Close()
						os.Exit(1)
					}
				}
			case ipn.NeedsLogin.String():
				e.Lien = st.AuthURL
				if e.Lien == "" && !demande {
					demande = local.StartLoginInteractive(ctx) == nil
				}
			}
			if e != dernier {
				ecrire(fichier, e)
				log.Print("état : ", e.Etat, " ", e.Adresse)
				dernier = e
			}
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(time.Second):
		}
	}
}

func ecrire(fichier string, e etat) {
	d, _ := json.Marshal(e)
	if err := os.WriteFile(fichier+".neuf", d, 0o600); err != nil {
		log.Print(err)
		return
	}
	if err := os.Rename(fichier+".neuf", fichier); err != nil {
		log.Print(err)
	}
}

func ouvrir(ctx context.Context, s *tsnet.Server, ip netip.Addr, tcp []int, udpMin, udpMax int) error {
	for _, port := range tcp {
		l, err := s.Listen("tcp4", ":"+strconv.Itoa(port))
		if err != nil {
			return err
		}
		go relayerTCP(l, net.JoinHostPort("127.0.0.1", strconv.Itoa(port)))
	}
	for port := udpMin; port <= udpMax; port++ {
		c, err := s.ListenPacket("udp4", netip.AddrPortFrom(ip, uint16(port)).String())
		if err != nil {
			return err
		}
		go relayerUDP(c, &net.UDPAddr{IP: net.IPv4(127, 0, 0, 1), Port: port})
	}
	return nil
}

func relayerTCP(l net.Listener, cible string) {
	for {
		c, err := l.Accept()
		if err != nil {
			return
		}
		go func() {
			defer c.Close()
			d, err := net.DialTimeout("tcp", cible, 5*time.Second)
			if err != nil {
				return
			}
			defer d.Close()
			var g sync.WaitGroup
			copier := func(vers, de net.Conn) {
				defer g.Done()
				_, err := io.Copy(vers, de)
				// Fin normale : on ferme un seul sens. Erreur : on coupe tout.
				if m, ok := vers.(interface{ CloseWrite() error }); ok && err == nil {
					m.CloseWrite()
				} else {
					vers.Close()
					de.Close()
				}
			}
			g.Add(2)
			go copier(d, c)
			go copier(c, d)
			g.Wait()
		}()
	}
}

// relayerUDP garde une prise locale par correspondant, pour que le serveur
// puisse répondre à chacun.
func relayerUDP(c net.PacketConn, cible *net.UDPAddr) {
	var verrou sync.Mutex
	prises := map[string]*net.UDPConn{}
	tampon := make([]byte, 65535)
	for {
		n, de, err := c.ReadFrom(tampon)
		if err != nil {
			if errors.Is(err, net.ErrClosed) || errors.Is(err, io.EOF) {
				return
			}
			time.Sleep(10 * time.Millisecond)
			continue
		}
		cle := de.String()
		verrou.Lock()
		p := prises[cle]
		if p == nil && len(prises) < clientsMax {
			if p, err = net.DialUDP("udp4", nil, cible); err == nil {
				p.SetReadBuffer(4 << 20)
				prises[cle] = p
				go func() {
					defer func() {
						verrou.Lock()
						delete(prises, cle)
						verrou.Unlock()
						p.Close()
					}()
					retour := make([]byte, 65535)
					for {
						p.SetReadDeadline(time.Now().Add(silenceMax))
						n, err := p.Read(retour)
						if errors.Is(err, syscall.ECONNREFUSED) {
							continue // le serveur n'écoute pas encore sur ce port
						}
						if err != nil {
							return
						}
						c.WriteTo(retour[:n], de)
					}
				}()
			} else {
				p = nil
			}
		}
		verrou.Unlock()
		if p != nil {
			p.Write(tampon[:n])
		}
	}
}
