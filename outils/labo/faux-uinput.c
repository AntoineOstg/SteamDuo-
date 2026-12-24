// Laboratoire seulement : faux /dev/uinput (LD_PRELOAD) qui écrit les évènements dans $SHIM_SORTIE,
// relus par injecteur.py. À compiler avec : gcc -shared -fPIC -o faux-uinput.so faux-uinput.c -ldl
#define _GNU_SOURCE
#include <dlfcn.h>
#include <fcntl.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <linux/uinput.h>
static char mien[4096];
static int est(const char*p){return p&&!strcmp(p,"/dev/uinput");}
int access(const char*p,int m){static int(*r)(const char*,int);if(!r)r=dlsym(RTLD_NEXT,"access");return est(p)?0:r(p,m);}
static int faux(void){static int(*r)(const char*,int,...);if(!r)r=dlsym(RTLD_NEXT,"open");int f=r("/dev/null",O_RDWR);if(f>=0&&f<4096)mien[f]=1;return f;}
#define OUV(n) int n(const char*p,int f,...){static int(*r)(const char*,int,...);mode_t m=0;va_list a;va_start(a,f);if(f&(O_CREAT|O_TMPFILE))m=va_arg(a,mode_t);va_end(a);if(est(p))return faux();if(!r)r=dlsym(RTLD_NEXT,#n);int d=r(p,f,m);if(d>=0&&d<4096)mien[d]=0;return d;}
OUV(open) OUV(open64)
int __open_2(const char*p,int f){return open(p,f);}
int __open64_2(const char*p,int f){return open64(p,f);}
int ioctl(int fd,unsigned long q,...){static int(*r)(int,unsigned long,...);va_list a;va_start(a,q);void*x=va_arg(a,void*);va_end(a);if(!r)r=dlsym(RTLD_NEXT,"ioctl");
 if(fd>=0&&fd<4096&&mien[fd]&&_IOC_TYPE(q)=='U'){ if(_IOC_DIR(q)&_IOC_READ){if(_IOC_NR(q)==45){*(unsigned*)x=5;return 0;} if(_IOC_NR(q)==44)snprintf(x,_IOC_SIZE(q),"input9999");} return 0;} return r(fd,q,x);}
ssize_t write(int fd,const void*b,size_t n){static ssize_t(*r)(int,const void*,size_t);static int s=-2;if(!r)r=dlsym(RTLD_NEXT,"write");
 if(fd>=0&&fd<4096&&mien[fd]){ if(s==-2)s=open(getenv("SHIM_SORTIE"),O_WRONLY|O_APPEND); const struct input_event*e=b;for(size_t i=0;i<n/sizeof*e;i++){char l[64];int k=snprintf(l,64,"%d %d %d\n",e[i].type,e[i].code,e[i].value);r(s,l,k);}return n;} return r(fd,b,n);}
int close(int fd){static int(*r)(int);if(!r)r=dlsym(RTLD_NEXT,"close");if(fd>=0&&fd<4096)mien[fd]=0;return r(fd);}
