import unittest
import copy
import trader as f
from trader import Q,H

class Checks(unittest.TestCase):
    def setUp(self):
        self.now=100*H
        self.a='EUR/USD'
        self.m=f.initial(self.now)['markets'][self.a]
        self.b=self.m['book']
        self.z=dict(side=1,formed=98*H,origin=92*H,price=80,age=0,low=90,high=92,atr=2)
        self.m['zones'].append(self.z)
        self.h=[(i*H,100,120 if i==96 else 105,91 if i==100 else 98,101) for i in range(80,101)]
        self.order=dict(time=self.now,detected=self.now+2000,side=1,stop=90,live='pending',shadow='pending')
    def test_contacts(self):
        f.decide(self.m,self.a,self.h,self.now+2000)
        self.assertEqual(self.m['signals'][0]['eq'],100)
        self.assertEqual(self.m['zones'],[])
        f.decide(self.m,self.a,self.h,self.now+3000)
        self.assertEqual(len(self.m['signals']),1)
    def test_unconfirmed(self):
        self.h[-5]=(96*H,100,105,98,101)
        self.h[-2]=(99*H,100,120,98,101)
        f.decide(self.m,self.a,self.h,self.now+2000)
        self.assertFalse(self.m['signals'])
        self.assertFalse(self.m['zones'])
    def test_downside(self):
        self.m['zones']=[]
        h=self.h[:16]+[(96*H,100,105,98,101),(97*H,100,103,90,96),(98*H,90,91,89,90)]
        h[10]=(90*H,100,121,98,100)
        f.setup(h,self.m,'Bitcoin');self.assertFalse(self.m['zones'])
        f.setup(h,self.m,'Nasdaq');self.assertEqual(self.m['zones'][0]['side'],-1)
        h[-1]=(98*H,93,97.99,92,93)
        f.setup(h,self.m,'Nasdaq');self.assertEqual(len(self.m['zones']),1)
    def test_no_future(self):
        allbars={k*Q:(100,102,99,100) for k in range(140)}
        cutoff=30*H
        before=f.hours(allbars,cutoff)
        for t in allbars:
            if t>=cutoff:allbars[t]=(100,99999,1,1)
        self.assertEqual(before,f.hours(allbars,cutoff))
        allbars.pop(29*H)
        self.assertEqual(len(f.hours(allbars,cutoff)),29)
    def test_fresh(self):
        self.m['signals']=[self.order]
        for s in [1900,2000]:f.sample(self.m,self.a,(self.now+s,100),self.now+2001)
        self.assertIsNone(self.b['position'])
        f.sample(self.m,self.a,(self.now+2200,100),self.now+2210)
        self.assertEqual(self.b['position']['target'],130)
        self.assertEqual(self.b['position']['risk'],25)
        f.sample(self.m,self.a,(self.now+2200,80),self.now+2220)
        self.assertIsNotNone(self.b['position'])
        f.sample(self.m,self.a,(self.now+2300,80),self.now+2310)
        self.assertAlmostEqual(self.b['balance'],10000-50-.045)
    def test_expire(self):
        self.m['signals']=[self.order]
        f.sample(self.m,self.a,(self.now+8000,104),self.now+8010)
        self.assertIsNone(self.b['position'])
        self.assertEqual(self.order['live'],'expired')
    def test_replay(self):
        m=self.m;m['signals']=[self.order]
        rows={self.now+i*Q:(100,101,99,100) for i in range(-100,2)}
        rows[self.now+Q]=(100,135,85,110)
        f.process(m,self.a,rows,None,self.now+2*Q+f.LAG,self.now)
        old=copy.deepcopy(m)
        f.process(m,self.a,rows,None,self.now+2*Q+f.LAG,self.now)
        self.assertEqual(m,old)
        self.assertEqual(m['replay']['trades'][0]['reason'],'stop')
        self.assertEqual(m['replay']['trades'][0]['time'],self.now+Q)
        self.assertIsNone(self.b['position'])
    def test_prelaunch(self):
        m=f.initial(self.now)['markets'][self.a]
        rows={i*Q:(100,104,99,101) for i in range(401)}
        f.process(m,self.a,rows,None,self.now+100,self.now)
        self.assertFalse(m['zones'] or m['signals'] or m['events'])
    def test_invalid_policy(self):
        s=f.initial(1);s['policy']='incorrect'
        with self.assertRaises(ValueError):f.verify(s)
    def test_short(self):
        f.enter(self.b,dict(self.order,side=-1,stop=110),self.now+Q,100,self.a)
        f.exit_or_mark(self.b,self.now+2*Q,(100,102,69,77))
        self.assertEqual(self.b['trades'][0]['exit'],70)
        self.assertTrue(2.9<self.b['trades'][0]['net_R']<3)
