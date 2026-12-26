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
 for(int q=0;q<N;q++){ double s=0,a=0,b=0;int k=0; for(int i=0;i<n;i++){ float C=V(q,i,3); X(sd,q,i)=NAN; if(C>0){a+=V(q,i,4);b+=V(q,i,5);} X(cv,q,i)=a;X(cb,q,i)=b; if(i&&C>0&&V(q,i-1,3)>0){double r=log(C/V(q,i-1,3));k++;double e=k<1440?1.0/k:1.0/1440;s+=e*(r*r-s);if(k>1440)X(sd,q,i)=sqrt(s)+1e-7;}else k=0; } }
 char nom[200]; printf("metodo|n|bruto pb|neto pb|t|acierto|cartera%%|caida%%|ops/dia 5 plazas||EX n|bruto|neto|t|cartera%%|caida%%\n");

 // --- ordenes limite que solo se mueven cuando el precio se ha alejado: distancia K*sd*raiz(m) desde el precio de referencia; se recoloca si el precio se aparta mas de mv*distancia
 int MM[]={15,60,240},HL[]={60,240,720}; float KK[]={1,1.5f,2,3,4},MV[]={0,0.5f}; const char*FN[]={"siempre","a favor de 24h","contra 24h"};
 for(int lado=1;lado>=-1;lado-=2)for(int m=0;m<3;m++)for(int k=0;k<5;k++)for(int v=0;v<2;v++)for(int h=0;h<3;h++)for(int tp=0;tp<3;tp++)for(int fl=0;fl<3;fl++){ no=0; long mov=0; for(int q=0;q<N;q++){ float px=0,ref=0,dist=0;
   for(int i=3000;i<n-800;i++){ float s=X(sd,q,i),C=V(q,i,3); if(!(s>0)||!(C>0)){px=0;continue;}
     int ok=1; if(fl){float P=V(q,i-1440,3); ok=P>0&&((C>P)==(lado>0))==(fl==1);} if(!ok){ if(px>0)mov++; px=0; continue; }
     if(!(px>0)||(i%MM[m]==0&&fabsf(C/ref-1)>MV[v]*dist)){ dist=KK[k]*s*sqrtf(MM[m]); if(dist<0.001f)dist=0.001f; ref=C; px=C*(1-lado*dist); mov++; }
     int j=i+1; float e=lado>0?V(q,j,2):V(q,j,1); if(!(e>0)){px=0;continue;} if(!(lado>0?e<px*0.9997f:e>px*1.0003f))continue;
     int u=j+HL[h],fn=u; float ob=px*(1+lado*dist*(tp==1?0.5f:1)),g=NAN; double c=MK+TK; for(int y=j+1;y<u&&tp;y++){float z=lado>0?V(q,y,1):V(q,y,2); if(lado>0?z>ob*1.0003f:z<ob*0.9997f){g=lado*(ob/px-1);c=2*MK;fn=y;break;}}
     if(g!=g){float ps=V(q,u,0); if(!(ps>0)){px=0;continue;} g=lado*(ps/px-1);} o[no++]=(Op){j,q,fn,g-c,g}; i=fn; px=0; } }
   sprintf(nom,"%s m%d k%.1f mueve%.2f max%d objetivo%d %s ordenes/dia %.0f",lado>0?"compra":"venta",MM[m],KK[k],MV[v],HL[h],tp,FN[fl],(double)mov/((n-3300)/1440.0)); rep(nom); } }
