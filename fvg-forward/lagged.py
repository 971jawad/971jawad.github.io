"""Independent prospective comparison using timestamped observations up to 15 minutes old."""
import math
import trader as f

NAMES = ('EUR/USD', 'Gold', 'Nasdaq')
LIMIT = 900

def initialize(state, now):
    if 'lagged_since' not in state:
        if any('lagged' in m for m in state['markets'].values()):
            raise ValueError('orphaned comparison account')
        state['lagged_since'] = now
        for name in NAMES:
            m = state['markets'][name]
            m['lagged'] = f.account()
            m['lagged_samples'] = 0
            m['lagged_last'] = None
            for q in m['signals']:
                q['lagged'] = 'before start'
    verify(state)

def register(m, since, now):
    b = m['lagged']
    busy = b['position'] is not None
    for q in m['signals']:
        if 'lagged' not in q:
            if q['time'] <= since or q['detected'] < since:
                q['lagged'] = 'before start'
            else:
                q['lagged'] = 'busy' if busy else 'pending'
        if q['lagged'] == 'pending':
            if now >= q['time'] + 2*f.H:
                q['lagged'] = 'expired'
            else:
                busy = True

def observe(m, name, tick, now, since):
    if name not in NAMES:
        return
    register(m, since, now)
    if not tick:
        return
    t, x, source = tick
    if (not 0 <= now-t <= LIMIT or not math.isfinite(x) or x <= 0
            or t <= max(since, m['lagged_last'] or 0)):
        return
    b = m['lagged']
    m['lagged_last'] = t
    m['lagged_samples'] += 1
    m['lagged_received'] = now
    old = b['position']
    f.exit_or_mark(b, t, (x,x,x,x))
    if old:
        if not b['position']:
            b['trades'][-1].update(exit_source=source, exit_observed=now)
        return
    for q in reversed(m['signals']):
        if q['lagged'] != 'pending':
            continue
        # A new observation alone is insufficient. Market time must also
        # postdate actual signal detection, even when the data is delayed.
        if t > max(q['detected'], q['time']):
            q['lagged'] = f.enter(b, q, t, x, name)
            if b['position']:
                b['position'].update(entry_source=source, observed=now)
        break

def verify(state):
    for name in NAMES:
        m = state['markets'][name]
        b = m['lagged']
        if not math.isclose(b['balance'], 10000+sum(t['net'] for t in b['trades']),abs_tol=1e-6,rel_tol=0):
            raise ValueError('lagged balance mismatch')
        if not math.isfinite(b['equity']) or sum(q.get('lagged')=='pending' for q in m['signals'])>1:
            raise ValueError('lagged state mismatch')
        lookup={q['time']:q for q in m['signals']}
        for p in b['trades'] + ([b['position']] if b['position'] else []):
            q=lookup[p['signal']]
            if not (state['lagged_since'] < q['time'] <= q['detected'] < p['time']
                    <= p['observed'] < q['time']+2*f.H and p['observed']-p['time']<=LIMIT):
                raise ValueError('lagged entry chronology')
            if 'exit_time' in p and not (p['exit_time']>p['time'] and 0<=p['exit_observed']-p['exit_time']<=LIMIT):
                raise ValueError('lagged exit chronology')
