import unittest
import trader as f
import observe as o
from unittest.mock import patch

class Observer(unittest.TestCase):
    def setUp(self):
        self.t=100*f.H
        self.name='Bitcoin'
        self.m=f.initial(self.t)['markets'][self.name]
        self.q=dict(live='pending',shadow='pending',side=1,time=self.t-1500,detected=self.t-150,stop=90)
        self.m['signals'].append(self.q)
    def tick(self,offset,price=100):
        o.consume(self.m,self.name,(self.t+offset,price,'test'),self.t)
    def test_fresh_only(self):
        for offset in [-200,-95,1]:self.tick(offset)
        self.assertEqual(self.q['live'],'pending')
        self.tick(-20)
        self.assertEqual(self.q['live'],'filled')
        self.tick(-20,75)
        self.assertIsNotNone(self.m['book']['position'])
        self.tick(-8,85)
        self.assertEqual(self.m['book']['trades'][0]['exit'],85)
    def test_expire_even_if_offline(self):
        o.consume(self.m,self.name,None,self.t+7200)
        self.assertEqual(self.q['live'],'expired')
    def test_wait_for_detection(self):
        self.q['detected']=self.t-10
        self.tick(-10)
        self.assertEqual(self.q['live'],'pending')
        self.tick(-9)
        self.assertEqual(self.q['live'],'filled')
    def test_no_unfinished_bar(self):
        rows={self.t+i*f.Q:(100,101,99,100) for i in range(-125,3)}
        for lag,expected in [(1,self.t),(15,self.t-f.Q),(1300,self.t-2*f.Q)]:
            m=f.initial(self.t)['markets'][self.name]
            o.bars(m,self.name,(rows,(self.t+65-lag,100)),self.t+65,self.t)
            self.assertEqual(m['through'],expected)
            self.assertEqual(f.LAG,1200)
    def test_bad_prices(self):
        for p in [float('nan'),-1,float('inf')]:self.tick(-5,p)
        self.assertIsNone(self.m['quote'])
    def test_no_symbol_substitution(self):
        with patch.object(o,'public',return_value={'chart':{'result':[{'meta':{'symbol':'GLD'}}]}}):
            with self.assertRaises(ValueError):o.quote('Gold')
    def test_expired_price_cannot_stop(self):
        self.q['detected']=self.t-200
        self.tick(-40)
        o.consume(self.m,self.name,(self.t,80,'test'),self.t+110)
        self.assertIsNotNone(self.m['book']['position'])
        self.assertEqual(self.m['quality'],'Delayed or closed')

class HealthRecovery(unittest.TestCase):
    def test_futures_fallback_keeps_symbol(self):
        def data(t):
            return {'chart':{'result':[{'meta':{'symbol':'GC=F','regularMarketTime':t,'regularMarketPrice':3000}}]}}
        with patch.object(o.time,'time',return_value=9000), patch.object(o,'public',side_effect=[data(7700),data(8399)]):
            self.assertEqual(o.quote('Gold'),(8399,3000,'Yahoo GC=F'))
    def test_annotation(self):
        m=dict(signals=[dict(side=1,stop=100,detected=8000,lagged='invalid price')])
        o.annotate(m,'lagged',(8005,99,'Yahoo NQ=F'),8610)
        self.assertEqual(m['signals'][0]['lagged_check']['result'],'entry through stop')
    def test_no_earlier_timestamp(self):
        m=dict(signals=[dict(side=-1,stop=100,detected=8000,lagged='invalid price')])
        o.annotate(m,'lagged',(7900,102,'Yahoo NQ=F'),8600)
        self.assertNotIn('lagged_check',m['signals'][0])
