import unittest
from unittest.mock import patch, call
import feed

class FeedTests(unittest.TestCase):
    def test_missing_intraday(self):
        t=1767191400  # Dec 31 2025 09:30 NY
        meta=dict(symbol="NQ=F",dataGranularity='1m',regularMarketTime=t+120,regularMarketPrice=20.)
        row=dict(meta=meta,timestamp=[t-60,t,t+60],indicators={'quote':[dict(open=[5,10,15],close=[6,12,20])]})
        with patch.object(feed,'fetch',side_effect=[{'meta':meta},{'meta':meta},row]) as fetch:
            result=feed.read("NQ=F","1m","5d")
            self.assertEqual(fetch.call_args,call('NQ=F','1m','7d',1))
            self.assertEqual(result['days'],{'2025-12-31':{0:(10,12),1:(15,20)}})
            self.assertEqual(result['time'],t+120)
    def test_no_substitution(self):
        with patch.object(feed,'fetch',return_value={'meta':dict(symbol='QQQ')}) as fetch:
            with self.assertRaises(RuntimeError):feed.read('NQ=F')
            self.assertEqual(fetch.call_count,4)
    def test_no_extended_equity_calls(self):
        with patch.object(feed,'fetch',side_effect=TimeoutError()) as fetch:
            with self.assertRaises(RuntimeError):feed.read('QQQ')
            self.assertEqual(fetch.call_count,2)
