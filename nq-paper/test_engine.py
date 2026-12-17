import json
import unittest
from engine import START, DATES, opening, previous, update, band, empty
from worker import wait_time

class Paper(unittest.TestCase):
    def setUp(self):
        self.start=opening(START)
        self.hist={d:{m:(100,101) for m in range(0,390,30)} for d in previous(START)}
        self.bars={0:(100,100),29:(100,102),31:(103,102),59:(102,97),388:(105,106),389:(104,105)}
        self.book=empty()['books']['QQQ']
    def poll(self,m,sec=0,lag=2,price=103,name='QQQ'):
        now=self.start+60*m+sec
        update(self.book,name,self.hist,dict(time=now-lag,price=price,days={START:self.bars}),now)
        return self.book['rows'][-1]
    def test_prior_only(self):
        self.hist[START]={0:(100,180)}
        self.assertEqual(band(self.hist,START,30)[0],14)
        self.assertAlmostEqual(band(self.hist,START,30)[1],.01)
        self.assertEqual(self.poll(30)['state'],'watching')
        self.assertEqual(self.poll(30,4)['state'],'pending')
        self.assertEqual(self.poll(31,1)['state'],'pending')
    def test_exit_restart_and_cost(self):
        r=self.poll(30,6)
        self.assertEqual(r['target'],self.start+31*60)
        self.assertLessEqual(wait_time(self.start+30*60+58,self.start,{'QQQ':self.book}),3)
        self.assertEqual(self.poll(31,8)['entry'],103)
        self.book=json.loads(json.dumps(self.book))
        self.assertEqual(self.poll(80)['side'],1)
        r=self.poll(388,8,price=105)
        self.assertAlmostEqual(r['net'],.25*(2-.00015*208)/103)
        self.assertEqual(self.poll(389,12,price=88)['exit'],105)
        self.assertEqual(len(self.book['rows']),1)
    def test_late(self):
        self.assertEqual(self.poll(31,1)['state'],'missed')
        self.assertNotIn('entry',self.poll(60,6))
    def test_stale_entry(self):
        self.poll(30,3)
        self.assertEqual(self.poll(31,50,lag=40)['state'],'pending')
        self.assertEqual(self.poll(32,0)['state'],'missed')
    def test_stale_signal(self):
        self.assertEqual(self.poll(30,48,lag=40)['state'],'missed')
    def test_unknown_first(self):
        del self.bars[29]
        self.assertEqual(self.poll(60,6)['state'],'watching')
        self.assertEqual(self.poll(435,0)['state'],'unavailable')
    def test_missing_history(self):
        del self.hist[previous(START)[3]]
        self.assertEqual(self.poll(30,6)['issue'],'History incomplete')
    def test_no_signal(self):
        self.bars.update({m-1:(100,101) for m in range(30,361,30)})
        self.assertEqual(self.poll(360,5)['state'],'flat')
    def test_short_futures(self):
        self.bars[29]=(100,98)
        self.assertEqual(self.poll(40,1,lag=602,name='NQ')['state'],'watching')
        self.assertEqual(self.poll(41,5,lag=602,name='NQ')['state'],'pending')
        self.assertEqual(self.poll(42,5,lag=602,name='NQ')['state'],'open')
        r=self.poll(400,5,lag=602,name='NQ')
        self.assertEqual(r['side'],-1)
        self.assertAlmostEqual(r['net'],.25*(-2-1.5)/103)
    def test_missing_exit(self):
        self.poll(30,4)
        self.poll(31,4)
        del self.bars[388],self.bars[389]
        self.assertEqual(self.poll(435)['state'],'unpriced')
        self.bars[389]=(99,100)
        self.assertEqual(self.poll(445)['method'],'recovered exit +1m')
    def test_pause_before_launch(self):
        update(self.book,'QQQ',self.hist,dict(time=self.start-1,days={}),self.start-1)
        self.assertFalse(self.book['rows'])
    def test_holidays_and_dst(self):
        self.assertNotIn('2026-12-25',DATES)
        self.assertNotIn('2026-12-24',DATES)
        self.assertEqual(opening('2027-03-15')-opening('2027-03-12'),71*3600)
    def test_catchup(self):
        update(self.book,'QQQ',self.hist,dict(time=opening('2026-12-21'),days={START:self.bars}),
               opening('2026-12-21'))
        self.assertEqual([r['state'] for r in self.book['rows']],['missed','watching'])
