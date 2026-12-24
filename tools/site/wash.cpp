// Generate the ink brush atlas for the passage. No input images.
// c++ -O3 -std=c++17 tools/site/wash.cpp -o /tmp/wash && /tmp/wash > /tmp/wash.ppm
// cwebp -quiet -m 6 -q 89 /tmp/wash.ppm -o static/site/scene/order/wash.webp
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

// Turn the two sides of the cap independently. A weaker turn in the
// far layers leaves thin films across the hollow of each roll.
void rollCap(V& p,int k,float offset){
    constexpr float turns[4][2]={{1.9f,2.6f},{-.9f,3.4f},{3.75f,.9f},{1.1f,-1.45f}};
    for(float side:{-1.f,1.f}){
        float dx=p.x-.55f*side, dy=p.y+.18f-offset;
        float turn=-side*turns[k][side>0]*expf(-22.f*(dx*dx+dy*dy)-1.3f*p.z*p.z);
        float c=cosf(turn)-1,s=sinf(turn);
        p.x+=dx*c-dy*s;
        p.y+=dy*c+dx*s;
    }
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
        // Stratify over the age and azimuth of a single thin sheet. Keep
        // the exposure fixed as we increase coverage of the stretched films.
        constexpr int rings=4096, spokes=3072;
        constexpr float mass=5000000.f/(rings*spokes);
        float tilt=(k==3?.83f:k==2?-.32f:.21f);
        for(int i=0;i<rings*spokes;i++){
            float a=(i%spokes+rnd())*(6.283185f/spokes);
            float u=(i/spokes+rnd())/rings, seed=13*k, t=u*1.68f;
            float ca=cosf(a),sa=sinf(a);
            V eddy=noise({ca*2,sa*2,seed});
            // Feed the stem continuously into a tightening spiral.
            float f=max(0.f,t-.38f);
            float angle=f*(6.1f+2.9f*f+eddy.y*2);
            float R=(.36f+.13f*eddy.x)*expf(-f*1.45f);
            float r=.47f-R*cosf(angle)+.09f*eddy.x;
            float y=-.12f+R*sinf(angle)+.095f*eddy.z+2.55f*min(0.f,t-.38f);
            // The backwash spreads parts of the stem into a fluted skirt.
            float flare=(t-.23f-.071f*sin(4*a+seed))/.048f;
            r+=expf(-flare*flare)*(.29f+.35f*eddy.z);
            // Vary pigment along the sheet before folding it. Each streak
            // then branches at the same creases as the surrounding film.
            float grain=a+.28f*t+.23f*eddy.x;
            float streak=noise({ca*7,sa*7,t*1.6f+seed}).x;
            float band=1.f+2.38f*streak+.47f*sinf(47*grain)+.38f*sinf(121*grain);
            float pigment=max(.045f,band)*smooth(min(1.f,u*15.f));
            if(k==1)y+=.16f*ca+.13f*sa;
            if(k==2){r*=1.15f;y+=.21f*cosf(3*a+.4f*t);}
            if(k==3){y=.6f*y-.04f; r*=.87f;}
            V p={r*ca,y,r*sa};
            // Roll the widest folds before adding smaller ripples to them.
            float amp=.306f;
            for(int j=0;j<6;j++){
                V q=p*(2.9f*float(1<<j))+V{seed,3,8};
                p=p+noise(q)*amp;
                amp*=.385f;
                if(j==0)rollCap(p,k,.22f*eddy.x);
            }
            float X=(.5f+p.x*(k==3?.49f:.465f))*N, Y=(.59f+(p.y*cosf(tilt)+p.z*sinf(tilt))*.49f)*N;
            if(X<0||Y<0||X>=N-1||Y>=N-1)continue;
            int x=int(X),yy=int(Y);
            for(int h=0;h<=1;h++)for(int l=0;l<=1;l++){
                float m=(1-abs(X-x-l))*(1-abs(Y-yy-h))*mass*pigment;
                int j=x+l+(yy+h)*N;
                density[j]+=m;
                depth[j]+=m*(.8f+p.z*cosf(tilt)-p.y*sinf(tilt));
            }
        }
        // Red resolves the creases, green carries depth-weighted scattered
        // light and blue retains the diffuse body for distant banks.
        Plane ds=diffuse(density,1), z=diffuse(depth,2);
        Plane narrow=diffuse(density,3), medium=diffuse(density,10),wide=diffuse(density,38);
        for(int i=0;i<N*N;i++){
            int x=i%N,y=i/N;
            float edge=smooth(min(1.f,min({x,y,N-x,N-y})/float(N*.12f)));
            // Box sums can leave small negative residuals in empty water.
            float D=max(0.f,.78f*density[i]+.18f*ds[i]+.04f*narrow[i]);
            float light=.35f+.48f*z[i]/(narrow[i]+6.f)+.31f*(D-medium[i])/(D+medium[i]+3);
            auto put=[&](int ch,float v){image[y+k/2*N][x+k%2*N][ch]=clamp(int(255*v),0,255);};
            put(0,edge*powf(1-expf(-D*.056f),1.50f));
            put(1,light);
            put(2,edge*(1-expf(-(.52f*wide[i]+.48f*medium[i])*.039f)));
        }
    }
    printf("P6\n%d %d\n255\n",2*N,2*N);
    fwrite(image,1,sizeof(image),stdout);
}
