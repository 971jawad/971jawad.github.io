import copy
import unittest
from unittest.mock import patch
import lagged as d
import observe as o
import trader as f

class LaggedTests(unittest.TestCase):
    def setUp(self):
        self.s=f.initial(1000)
        self.t=100000
        d.initialize(self.s,self.t-4000)
        self.m=self.s['markets']['Gold']
        self.q=dict(time=self.t-1800,detected=self.t-720,stop=99.,side=1,live='pending',shadow='pending')
        self.m['signals'].append(self.q)

    def tick(self,t,x=100,now=None):
        d.observe(self.m,'Gold',(t,x,'Yahoo GC=F'),now or self.t,self.s['lagged_since'])

    def test_separate(self):
        old=copy.deepcopy(self.m['book'])
        self.tick(self.t-610)
        self.assertEqual(self.q['lagged'],'filled')
        self.assertEqual(self.q['live'],'pending')
        self.assertEqual(self.m['book'],old)
        self.assertIsNone(self.m['replay']['position'])
        self.tick(self.t-610,90)
        self.assertFalse(self.m['lagged']['trades'])
        self.tick(self.t-580,98,self.t+30)
        self.assertEqual(self.m['lagged']['trades'][0]['exit'],98)
        d.verify(self.s)

    def test_no_pre_detection_quotes(self):
        for t in [self.t-1100,self.t-770,self.t-720,self.t+1]:
            self.tick(t)
        self.assertIsNone(self.m['lagged']['position'])
        self.assertEqual(self.q['lagged'],'pending')

    def test_too_late(self):
        self.tick(self.t+7200,now=self.t+7200)
        self.assertEqual(self.q['lagged'],'expired')

    def test_no_reinitialization(self):
        self.tick(self.t-600)
        original=copy.deepcopy(self.s)
        d.initialize(self.s,self.t+600)
        self.assertEqual(self.s,original)
        del self.m['lagged']
        with self.assertRaises(KeyError):d.initialize(self.s,self.t+700)

    def test_pre_start(self):
        self.q['time']=self.s['lagged_since']-1
        self.tick(self.t-600)
        self.assertEqual(self.q['lagged'],'before start')

    def test_second_fx_server(self):
        def ticker(t):
            return {'chart':{'result':[{'meta':dict(symbol='EURUSD=X',regularMarketTime=t,regularMarketPrice=1.07)}]}}
        with patch.object(o.time,'time',return_value=self.t), patch.object(o,'public',side_effect=[ticker(self.t-180),ticker(self.t-10)]):
            self.assertEqual(o.quote('EUR/USD')[0],self.t-10)

    def test_no_old_stops(self):
        self.tick(self.t-600)
        self.tick(self.t-500,90,self.t+500)
        self.assertTrue(self.m['lagged']['position'])
        self.assertFalse(self.m['lagged']['trades'])
