import unittest
from worker import opening, startup_wait

class StartupTests(unittest.TestCase):
    def test_early_wait_only(self):
        for day in ('2026-12-31','2027-07-14'):
            t=opening(day)
            self.assertEqual(startup_wait(t-111*60,day),21*60)
            self.assertEqual(startup_wait(t-140*60,day),50*60)
            self.assertIsNone(startup_wait(t-141*60,day))
            self.assertEqual(startup_wait(t-90*60,day),0)
            self.assertEqual(startup_wait(t+10*60,day),0)
            self.assertIsNone(startup_wait(t+476*60,day))
    def test_holiday(self):
        day='2027-01-01'
        self.assertIsNone(startup_wait(opening(day),day))
