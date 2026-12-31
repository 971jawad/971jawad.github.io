import copy, unittest
from engine import opening, START, previous, update, empty
from replay import KEY,step,verify
class Delayed(unittest.TestCase):
    def setUp(self):
        self.t=opening(START)
        self.hist={d:{m:(100,101) for m in range(0,390,30)} for d in previous(START)}
        self.bars={0:(100,100),29:(100,102),31:(103,101),59:(100,96),388:(106,97),389:(110,80)}
        self.s=empty()
    def poll(self,n):
        now=self.t+n*60
        q=dict(time=now,days={START:self.bars},price=1)
        b=self.s['books']['QQQ']
        update(b,'QQQ',self.hist,q,now)
        before=copy.deepcopy(b)
        step(self.s,self.hist,q,now)
        self.assertEqual(before,b)
        return self.s[KEY]['rows'][0]
    def test_event_clock(self):
        self.assertEqual(self.poll(29)['state'],'watching')
        self.assertEqual(self.poll(30)['state'],'pending')
        self.assertNotIn('entry',self.poll(31))
        self.assertEqual(self.poll(32)['entry'],103)
        self.assertNotIn('exit',self.poll(388))
        r=self.poll(389)
        self.assertEqual(r['exit'],106)
        self.assertAlmostEqual(r['net'],.25*(3-.00015*209)/103)
    def test_late_equals_sequential(self):
        a=copy.deepcopy(self.poll(1000))
        self.assertEqual(self.s['books']['QQQ']['rows'][0]['state'],'missed')
        self.s=empty()
        for m in [30,31,32,389]:r=self.poll(m)
        for key in ['entry','exit','entryTime','exitTime','signal','side','net']:self.assertEqual(a[key],r[key])
        self.assertGreater(a['detected'],a['exitTime'])
        self.assertEqual(self.s['books']['QQQ']['rows'][0]['state'],'closed')
    def test_no_future(self):
        for m in [31,59,388,389]:self.bars[m]=(70,77)
        self.hist[START]={0:(100,10000)}
        self.assertEqual(self.poll(1000)['side'],1)
    def test_retry_exact_bar(self):
        del self.bars[31]
        self.assertEqual(self.poll(550)['state'],'pending')
        self.bars[31]=(101,80)
        first=copy.deepcopy(self.poll(610))
        self.assertEqual(first['entry'],101)
        self.bars[31]=(1,1)
        self.assertEqual(first,self.poll(700))
    def test_no_outcome_filter(self):
        self.bars[29]=(100,98)
        r=self.poll(1000)
        self.assertEqual(r['side'],-1)
        self.assertLess(r['net'],0)
        r['entryTime']=r['signal']
        with self.assertRaises(ValueError):verify(self.s)
    def test_stale_observation(self):
        self.poll(30)
        step(self.s,self.hist,dict(time=self.t+31*60,days={START:self.bars}),self.t+900*60)
        self.assertNotIn('entry',self.s[KEY]['rows'][0])
    def test_nq_delayed_retry(self):
        b=self.s['books']['NQ']
        data=dict(time=self.t+500*60,days={START:{}})
        update(b,'NQ',self.hist,data,data['time'])
        self.assertEqual(b['rows'][0]['state'],'watching')
        data['days'][START]=self.bars
        update(b,'NQ',self.hist,data,data['time']+60)
        self.assertEqual(b['rows'][0]['state'],'closed')
