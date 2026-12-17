"""Operational data check, never opens or changes a ledger."""
import feed,model
from pathlib import Path
import pandas as pd
day=feed.now().normalize()
required=pd.bdate_range(end=day-pd.Timedelta('1D'),periods=23)
for file in Path('.bars').glob('*.csv'):
    if file.stem[:8]<(day-pd.Timedelta('45D')).strftime('%Y%m%d'):file.unlink()
def report():
    missing=[x.strftime('%Y-%m-%d') for x in required if not (feed.cache/x.strftime('%Y%m%d.csv')).exists()]
    print('Missing weekdays',missing,flush=True)
report()
try:
    h=feed.history(day)
    print('Warm-up bars',len(h))
    report()
    # Smoke test only. Evaluate a completed prior-day window without passing any result to the ledger.
    t=dict(model.clocks(required[-1]))
    t=next(x for x,k in t.items() if k==1)
    m=feed.context(t.normalize())
    a,p,y,zone,signals=model.forecast(h,1,t,m)
    assert model.np.isfinite(model.simulate(1,t.toordinal(),0,p,a,signals)).all()
    assert model.np.isfinite(model.forecast(h,5,required[-1]+pd.Timedelta('13h'),m)[2]).all()
    print('Forecast and simulation smoke tests passed. No ledger access.')
except Exception as err:
    print('::warning::Warm-up not ready',type(err).__name__,str(err)[:80])
    report()
