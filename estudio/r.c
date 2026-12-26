// estudio rapido: velas de 1 min. Entreno 9 meses, examen 3 meses. Costes: mercado 0.045%+0.02% por lado, limite 0.015%
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
int n,N,btc; float*D; char nm[64][16];
#define V(q,i,z) D[((long)(q)*n+(i))*6+(z)]
float*sd; double*cv,*cb; 
#define X(a,q,i) a[(long)(q)*n+(i)]
typedef struct{int i,q,f;float r,g;}Op; Op*o; int no; static const double TK=0.00065,MK=0.00015; int CO;
static int cmp(const void*a,const void*b){const Op*x=a,*y=b;return x->i!=y->i?x->i-y->i:(x->q*7919%101)-(y->q*7919%101);}
static void rep(const char*nom){ if(no<150)return; qsort(o,no,sizeof(Op),cmp); double R[2][9]; for(int c=0;c<2;c++){ int A=c?CO:3000,B=c?n:CO; static double d[400]; memset(d,0,sizeof d); double s=0,g=0;int k=0,w=0; int fin[5]={0}; static double p[400]; memset(p,0,sizeof p); int kp=0; for(int z=0;z<no;z++){ if(o[z].i<A||o[z].f>=B)continue; s+=o[z].r;g+=o[z].g;k++;w+=o[z].r>0;d[o[z].i/1440]+=o[z].r; for(int y=0;y<5;y++)if(fin[y]<=o[z].i){fin[y]=o[z].f+1;p[o[z].f/1440]+=o[z].r/5;kp++;break;} }
  int a=A/1440,b=B/1440; double m=0,m2=0,E=1,pk=1,dd=0; for(int y=a;y<b;y++){m+=d[y];m2+=d[y]*d[y];E*=1+p[y];if(E>pk)pk=E;if(1-E/pk>dd)dd=1-E/pk;} int nd=b-a; m/=nd; double sg=sqrt(m2/nd-m*m); R[c][0]=k;R[c][1]=k?g/k*1e4:0;R[c][2]=k?s/k*1e4:0;R[c][3]=sg>0?m/sg*sqrt(nd):0;R[c][4]=k?(double)w/k:0;R[c][5]=(E-1)*100;R[c][6]=dd*100;R[c][7]=(double)kp/nd; }
 printf("%s|%.0f|%.1f|%.1f|%.2f|%.2f|%.0f|%.0f|%.1f||%.0f|%.1f|%.1f|%.2f|%.0f|%.0f\n",nom,R[0][0],R[0][1],R[0][2],R[0][3],R[0][4],R[0][5],R[0][6],R[0][7],R[1][0],R[1][1],R[1][2],R[1][3],R[1][5],R[1][6]); }
static double sum(double*c,int q,int i,int w){return X(c,q,i)-X(c,q,i-w);}
int main(int ac,char**av){ FILE*f=fopen("m.txt","r"); if(fscanf(f,"%d %d %d",&n,&N,&btc)!=3)return 1; for(int q=0;q<N;q++)if(fscanf(f,"%15s",nm[q])!=1)return 1; fclose(f); long S=(long)n*N; D=malloc(S*24); f=fopen(ac>1?av[1]:"d.bin","rb"); if(fread(D,24,S,f)!=(size_t)S)return 2; fclose(f); sd=malloc(S*4);cv=malloc(S*8);cb=malloc(S*8);o=malloc(sizeof(Op)*20000000L); CO=n-91*1440;
 int az=getenv("AZAR")!=0;
 for(int q=0;q<N;q++){ double s=0,a=0,b=0;int k=0; for(int i=0;i<n;i++){ float C=V(q,i,3); X(sd,q,i)=NAN; if(C>0){a+=V(q,i,4);b+=V(q,i,5);} X(cv,q,i)=a;X(cb,q,i)=b; if(i&&C>0&&V(q,i-1,3)>0){double r=log(C/V(q,i-1,3));k++;double e=k<1440?1.0/k:1.0/1440;s+=e*(r*r-s);if(k>1440)X(sd,q,i)=sqrt(s)+1e-7;}else k=0; } }
 char nom[120]; int LAT[]={0,1,10}; printf("metodo|n|bruto pb|neto pb|t|acierto|cartera%%|caida%%|ops/dia 5 plazas||EX n|bruto|neto|t|cartera%%|caida%%\n");
 // --- a mercado
 int W[]={1,5,15,60},HH[]={5,15,60,240}; float Z[]={3,5,8};
 for(int fam=0;fam<3;fam++)for(int w=0;w<4;w++)for(int z=0;z<3;z++)for(int h=0;h<4;h++)for(int l=0;l<3;l++)for(int sg=1;sg>=-1;sg-=2){ if(l==2&&h<2)continue; no=0; for(int q=0;q<N;q++){ if(fam==2&&q==btc)continue; int lib=0; for(int i=3000;i<n-300;i++){ if(i<lib)continue; float s=X(sd,q,i); if(!(s>0))continue; int ww=W[w]; float C=V(q,i,3),P=V(q,i-ww,3); if(!(C>0)||!(P>0))continue; float x=0; double rs=s*sqrt(ww);
     if(az){unsigned g=(unsigned)q*73856093u^(unsigned)i*19349663u^(unsigned)(w*31+z)*83492791u;g^=g>>13;g*=0x5bd1e995;g^=g>>15;if(g%(300*(z+1)))continue;x=(g>>9)&1?1:-1;}
     else if(fam==0){ x=(C/P-1)/rs; if(fabsf(x)<Z[z])continue; }
     else if(fam==1){ double v=sum(cv,q,i,ww),b=sum(cb,q,i,ww),v0=sum(cv,q,i,1440)/1440*ww; if(v<2*v0||v<=0)continue; double im=2*b/v-1; float T[]={0.2,0.35,0.5}; if(fabs(im)<T[z])continue; x=im; }
     else { float sb=X(sd,btc,i),B1=V(btc,i,3),B0=V(btc,i-ww,3); if(!(sb>0))continue; float xb=(B1/B0-1)/(sb*sqrt(ww)),xc=(C/P-1)/rs; if(fabsf(xb)<Z[z])continue; float g=xb-xc; if((xb>0?g:-g)<Z[z]*0.6)continue; x=xb; }
     int d=(x>0?1:-1)*sg,e=i+1+LAT[l],u=e+HH[h]; float pe=V(q,e,0),ps=V(q,u,0); if(!(pe>0)||!(ps>0))continue; float g=d*(ps/pe-1); o[no++]=(Op){e,q,u,g-2*TK,g}; lib=u; if(no>19999990)break; } }
   sprintf(nom,"%s w%d z%d mantiene%d retraso%d %s",az?"azar":fam==0?"impulso":fam==1?"compradores":"rezagada BTC",W[w],z,HH[h],LAT[l],sg>0?"a favor":"en contra"); rep(nom); }
 // --- con ordenes limite: a k*sd del precio, se recolocan cada m minutos; se cumple solo si el precio la atraviesa un 0.03%; sale en el precio de referencia (limite) o a mercado
 int MM[]={1,5,15},HL[]={5,15,60}; float KK[]={2,3,4,6}; for(int lado=1;lado>=-1;lado-=2)for(int m=0;m<3;m++)for(int k=0;k<4;k++)for(int h=0;h<3;h++)for(int tp=0;tp<3;tp++){ no=0; for(int q=0;q<N;q++)for(int i=3000;i<n-200;i+=MM[m]){ float s=X(sd,q,i),C=V(q,i,3); if(!(s>0)||!(C>0))continue; float dist=KK[k]*s*sqrt(MM[m]); if(dist<0.001)dist=0.001; float px=C*(1-lado*dist); int j,fi=0; for(j=i+1;j<=i+MM[m];j++){ float e=lado>0?V(q,j,2):V(q,j,1); if(!(e>0))break; if(lado>0?e<px*0.9997:e>px*1.0003){fi=j;break;} } if(!fi)continue;
     int u=fi+HL[h]; float ob=tp==0?NAN:px*(1+lado*dist*(tp==1?0.5f:1)); float g=NAN;double c=MK+TK;int fn=u; for(j=fi+1;j<u&&tp;j++){float e=lado>0?V(q,j,1):V(q,j,2); if(lado>0?e>ob*1.0003:e<ob*0.9997){g=lado*(ob/px-1);c=2*MK;fn=j;break;}} if(g!=g){float ps=V(q,u,0); if(!(ps>0))continue; g=lado*(ps/px-1);} o[no++]=(Op){fi,q,fn,g-c,g}; while(i+MM[m]<=fn)i+=MM[m]; }
   sprintf(nom,"limite %s cada%d k%.0f max%d objetivo%d",lado>0?"compra":"venta",MM[m],KK[k],HL[h],tp); rep(nom); } }
