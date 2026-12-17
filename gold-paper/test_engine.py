import unittest
from unittest.mock import patch
import engine as e
from engine import T,M,H,stamp,np,pd
from model import forecast
d=T('2026-12-18');t=d+13*H
def order():
    return dict(sign=-1,distance=10.,decision=stamp(t),detected=stamp(t+M*3),deadline=stamp(t+3*H),rule='Triple',planned=stamp(t+M),live='pending',replay='pending')
class Test(unittest.TestCase):
    def setUp(self):
        self.s=dict(quote=None,live=e.book(),replay=e.book(),signals=[order()])
    def test_fresh(self):
        s=self.s
        e.spot(s,t+M*2,3000)
        self.assertIsNone(s['live']['position'])
        e.spot(s,t+M*4,3001)
        self.assertEqual(s['live']['position']['ounces'],25)
        e.spot(s,t+M*3,3100)
        self.assertFalse(s['live']['closed'])
        e.spot(s,t+M*5,3015)
        self.assertAlmostEqual(s['live']['balance'],100000-14*25-6016*.0004*25)
        self.assertEqual(s['replay']['balance'],100000)
    def test_expire(self):
        e.spot(self.s,t+2*H,3030)
        self.assertEqual(self.s['signals'][0]['live'],'expired')
    def test_shadow(self):
        x=self.s;o=x['signals'][0]
        df=pd.DataFrame(dict(open=[3001,3014],high=[3002,3015],low=[3000,3009],close=[3000,3010]),index=[t+M,t+M*2])
        for end in [1,2,2,3,3]:
            e.replay(x,o,df,t+end*M)
            self.assertEqual(len(x['replay']['closed']),int(end==3))
        self.assertEqual(x['replay']['closed'][0]['exit_price'],3014)
    def test_trail(self):
        b=e.book();o=dict(order(),sign=1,rule='Trend')
        e.enter(b,o,t+M,3000)
        e.manage(b,t+3*H-M,3001,3020,2995,3012)
        e.manage(b,t+3*H,3012,3030,3005,3020)
        self.assertEqual(b['position']['stop'],3000)
        e.manage(b,t+3*H+M,3020,3030,3008,3026)
        self.assertEqual(b['position']['stop'],3020)
        e.manage(b,t+3*H+M*2,3022,3040,3015,3025)
        self.assertEqual(b['closed'][0]['exit_price'],3020)
    def test_no_future(self):
        ix=pd.date_range(end=t+H,periods=4500,freq='5min')
        rng=np.random.default_rng(22)
        x=3000+rng.normal(size=len(ix)).cumsum()
        df=pd.DataFrame(dict(open=x,high=x+2,low=x-2,close=x+.1,volume=3),index=ix)
        macro=pd.DataFrame(dict(usd=[.01],vix=[1],breadth=[.01],rel=[0]),index=[d-24*H])
        for k in [1,5]:
            a=forecast(df,k,t,macro)
            df.loc[t:]*=2
            b=forecast(df,k,t,macro)
            np.testing.assert_equal(a[:3],b[:3])
    def test_triple(self):
        s=dict(sessions=[],signals=[],first='sell')
        with patch('engine.forecast',return_value=(10,3000,[-.2,-.1],True,None)):
            e.decision(s,t,5,None,None)
        self.assertEqual(s['signals'][0]['sign'],-1)
    def test_dst(self):
        self.assertEqual(list(e.clocks(d))[3][0].hour,13)
        self.assertEqual(list(e.clocks(T('2026-07-01')))[3][0].hour,12)
if __name__=='__main__':unittest.main()
