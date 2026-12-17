#include <random>
#include <cstdint>
#include <algorithm>
// A source bar holds O,H,L,C movements relative to the preceding close, in ATR.
// At offset zero they are relative to the entry open. Same path for buy and sell.
extern "C" void simulate(const float* lib, int bars, int stride, int dist, int count, uint64_t seed, double* out) {
    std::mt19937_64 rng(seed);
    for (int p=0;p<count;++p) {
        bool buy=true,sell=true;
        double l=0,s=0,level=0;
        int donor=0;
        for(int t=0; t<bars && (buy || sell); ++t) {
            if(t%stride==0) donor=rng()&63;
            auto q=lib+4*(donor*bars+t);
            if (buy && level+q[2]<=-dist) {buy=false; l=std::min(double(-dist),level+q[0]);}
            if (sell && level+q[1]>=dist) {sell=false; s=std::max(double(dist),level+q[0]);}
            level+=q[3];
        }
        out[p*4]=buy?level:l;
        out[p*4+1]=sell?level:s;
        out[p*4+2]=!buy;
        out[p*4+3]=!sell;
    }
}
