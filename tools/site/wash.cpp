// Generate the ink brush atlas for the passage. No input images.
// c++ -O3 -std=c++17 tools/site/wash.cpp -o /tmp/wash && /tmp/wash > /tmp/wash.ppm
// cwebp -quiet -q 93 /tmp/wash.ppm -o static/site/scene/order/wash.webp
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <random>
#include <vector>
using namespace std;

struct V {
    float x,y,z;
    V operator+(V b) const {return {x+b.x,y+b.y,z+b.z};}
    V operator*(float s) const {return {x*s,y*s,z*s};}
};

mt19937 rng(517);
float rnd(){return float(rng())/float(rng.max());}
V lut[65536];
float smooth(float x){return x*x*(3-2*x);}
V noise(V p){
    int a=floorf(p.x),b=floorf(p.y),c=floorf(p.z);
    float u=smooth(p.x-a),v=smooth(p.y-b),w=smooth(p.z-c);
    int i=(a+157*b+12601*c)&65535;
    auto row=[&](int j){return lut[(i+j)&65535]*(1-u)+lut[(i+j+1)&65535]*u;};
    return (row(0)*(1-v)+row(157)*v)*(1-w)+(row(12601)*(1-v)+row(12758)*v)*w;
}

const int N=768;
using Plane=vector<float>;
unsigned char image[2*N][2*N][3];
Plane diffuse(const Plane &src,int r) {
    Plane a=src,b(N*N);
    for(int pass=0;pass<4;pass++){
        for(int y=0;y<N;y++){
            float s=0;
            for(int x=-r;x<N;x++){
                if(x+r<N)s+=a[x+r+y*N];
                if(x>r)s-=a[x-r-1+y*N];
                if(x>=0)b[y+x*N]=s/(2*r+1);
            }
        }
        a.swap(b);
    }
    return a;
}

int main(){
    for(V& p:lut)p={rnd()-.5f,rnd()-.5f,rnd()-.5f};
    for(int k=0;k<4;k++){
        Plane density(N*N),depth(N*N);
        // A continuously injected sheet overtakes itself at the cap. The
        // returning lip sheds thinner secondary rolls into the trailing water.
        for(int i=0;i<5000000;i++){
            float a=rnd()*6.283185f, u=rnd(), seed=13*k, t=u*1.68f;
            float ca=cosf(a),sa=sinf(a);
            V eddy=noise({ca*2,sa*2,seed});
            float r=.09f, y=-1+t*2.7f;
            float d=(rnd()+rnd()+rnd()-1.5f);
            if(t>.30f){
                float f=t-.30f;
                float angle=f*(6.6f+2.9f*f+eddy.y*2)+.12f*d;
                float R=(.36f+.13f*eddy.x)*expf(-f*1.6f);
                r=.47f-R*cosf(angle)+.09f*eddy.x;
                y=-.19f+R*sinf(angle)+.095f*eddy.z;
            }
            if(k==1)y+=.16f*ca+.13f*sa;
            if(k==2){r*=1.15f;y+=.21f*cosf(3*a+.4f*t);}
            if(k==3){y=.6f*y-.04f; r*=.87f;}
            r+=d*(.009f+.024f*rnd()*rnd());
            V p={r*ca,y,r*sa};
            float amp=.31f;
            for(int j=0;j<7;j++){
                V q=p*(2.7f*float(1<<j))+V{seed,3,8};
                p=p+noise(q)*amp;
                amp*=.46f;
            }
            float tilt=(k==3?.83f:k==2?-.32f:.21f);
            float X=(.5f+p.x*.49f)*N, Y=(.59f+(p.y*cosf(tilt)+p.z*sinf(tilt))*.49f)*N;
            int x=int(X),yy=int(Y);
            if(x<0||yy<0||x+1>=N||yy+1>=N)continue;
            for(int h=0;h<=1;h++)for(int l=0;l<=1;l++){
                float m=(1-abs(X-x-l))*(1-abs(Y-yy-h));
                int j=x+l+(yy+h)*N;
                density[j]+=m;
                depth[j]+=m*(.8f+p.z*cosf(tilt)-p.y*sinf(tilt));
            }
        }
        Plane ds=diffuse(density,1), z=diffuse(depth,2);
        Plane narrow=diffuse(density,3), medium=diffuse(density,10),wide=diffuse(density,38);
        for(int i=0;i<N*N;i++){
            int x=i%N,y=i/N;
            float edge=smooth(min(1.f,min({x,y,N-x,N-y})/float(N*.12f)));
            float D=.48f*density[i]+.40f*ds[i]+.12f*narrow[i];
            float light=.35f+.48f*z[i]/(narrow[i]+6.f)+.31f*(D-medium[i])/(D+medium[i]+3);
            auto put=[&](int ch,float v){image[y+k/2*N][x+k%2*N][ch]=clamp(int(255*v),0,255);};
            put(0,edge*(1-expf(-D*.05f)));
            put(1,light);
            put(2,edge*(1-expf(-(.52f*wide[i]+.48f*medium[i])*.042f)));
        }
    }
    printf("P6\n%d %d\n255\n",2*N,2*N);
    fwrite(image,1,sizeof(image),stdout);
}
