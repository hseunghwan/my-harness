"""Replay an observed NLT create workflow inside its authenticated Orca tab."""
import argparse
import copy
import json
import math
import secrets
import subprocess
import time
from urllib.parse import urlsplit

MODES = {
    'experience': ('boiYH', 'boilL', {'boiVf', 'boiUw', 'boiUx', 'boiUe'}),
    'company': ('brMmW', 'brMmb', {'brMaz','brMad','brMao','brMaD','brMZz','brMbS','brMbX','brMnj'}),
    'portfolio': ('biURt6', 'biURz6', {'biTAh0','biTAr0','biTAb0','bojfL','biTAy0','bojep','brPnr'}),
}

def prepare(template, kind, values, owner):
    wf, _, allowed = MODES[kind]
    if template.get('user_id') != owner or len(template.get('calls', [])) != 1 or template['calls'][0].get('item_id') != wf:
        raise ValueError('Wrong owner or workflow; capture the intended UI save again')
    if not values or set(values) - allowed:
        raise ValueError('Unknown or empty input fields')
    if kind == 'experience':
        if not isinstance(values.get('boiVf'), str) or not 0 < len(values['boiVf'].encode('utf-16-le')) // 2 < 150:
            raise ValueError('Experience must contain 1–149 UTF-16 code units')
        if not all(type(values.get(k)) in (int,float) and math.isfinite(values[k]) for k in ('boiUw','boiUx')) or values['boiUw'] > values['boiUx']:
            raise ValueError('Valid start and end timestamps required')
    if kind == 'company':
        if set(values) != allowed:
            raise ValueError('Provide every company field explicitly; use null size and empty research when unknown')
        if not all(isinstance(values.get(k), str) and values[k].strip() for k in ('brMZz','brMbS','brMbX')):
            raise ValueError('Company name, summary, reflection required')
        if values.get('brMaD') not in (None, '___', '____', '____0', '____1', '____2', '____3', 'ngo'):
            raise ValueError('Unknown company size option')
        if not all(isinstance(values[k],str) for k in allowed-{'brMaD','brMnj'}):
            raise ValueError('Company text fields must be strings')
        custom = values.get('brMnj', {})
        if set(custom) != {'custom._____', 'custom._____1'} or not all(isinstance(v,str) for v in custom.values()):
            raise ValueError('Explicit job and industry text required')
    if kind == 'portfolio':
        if set(values) != allowed or not all(isinstance(values[k],str) for k in allowed-{'biTAy0'}):
            raise ValueError('Provide all tracker fields explicitly; unknown text fields may be empty')
        if not values['biTAh0'].strip() or values['biTAy0'] is not None and (type(values['biTAy0']) not in (int,float) or not math.isfinite(values['biTAy0'])):
            raise ValueError('Company name and numeric or null deadline required')
        if values['brPnr'] and (urlsplit(values['brPnr']).scheme not in ('http','https') or not urlsplit(values['brPnr']).hostname):
            raise ValueError('Posting link must be HTTP(S)')
    body = copy.deepcopy(template)
    call = body['calls'][0]
    states = call['client_state']['element_state']
    for element, value in values.items():
        matches = [s for k,s in states.items() if k.rsplit(':', 1)[-1] == element]
        if len(matches) != 1:
            raise ValueError(f'Expected exactly one state for {element}')
        if element == 'brMnj': matches[0].update(value)
        else: matches[0].update(value=value, value_that_is_valid=value)
    now = int(time.time()*1000)
    call.update(run_id=f'{now}x{secrets.randbelow(10**17):017d}', server_call_id=f'{now}x{secrets.randbelow(10**17):017d}', current_date_time=now, uid_generator={'timestamp':now,'seed':secrets.randbelow(10**14)}, random_seed=secrets.randbelow(10**12)/10**12)
    body.update(wait_for=[], should_stream=False)
    return body

def decode_body(text):
    try: data = json.loads(text)
    except json.JSONDecodeError: data = json.loads(json.loads('"'+text+'"'))
    return json.loads(data) if isinstance(data, str) else data

def outcome(data, call, action):
    result = data.get(call["server_call_id"], {})
    created = result.get('step_results', {}).get(action, {}).get('return_value')
    if result.get('outcome') != 'success' or not isinstance(created, str) or '__LOOKUP__' not in created:
        raise ValueError('Creation not confirmed; inspect the list before any retry')
    return created.split('__LOOKUP__', 1)[1]

def orca(page, *args):
    result = json.loads(subprocess.check_output(['orca', *args, '--page', page, '--json'], text=True))
    if not result.get('ok'):
        raise ValueError('Orca failed: '+str(result.get('error', {})))
    return result['result']

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--page', required=True)
    parser.add_argument('--owner', required=True)
    parser.add_argument('--kind', choices=MODES, default='experience')
    parser.add_argument('--values', required=True, help='JSON file of observed element IDs to values')
    parser.add_argument('--apply', action='store_true', help='Execute once; otherwise validate only')
    args = parser.parse_args()
    values = json.loads(open(args.values, encoding='utf-8').read())
    snap = orca(args.page, 'snapshot')
    if urlsplit(snap.get('origin','')).path.rstrip('/') != '/mypage/'+args.owner or urlsplit(snap['origin']).hostname != 'nextleveltransform.com':
        raise ValueError('Open the authenticated owner mypage first')
    identity = values.get({'experience':'boiVf','company':'brMZz','portfolio':'biTAh0'}[args.kind])
    if identity and identity in snap['snapshot']:
        raise ValueError('This content is already visible; inspect before creating a duplicate')
    wf, action, _ = MODES[args.kind]
    candidates = []
    for r in orca(args.page, 'network')['requests']:
        if r.get('url') != 'https://nextleveltransform.com/workflow/start': continue
        try: body = json.loads(r.get('postData',''))
        except ValueError: continue
        if len(body.get('calls',[])) == 1 and body['calls'][0].get('item_id') == wf and r.get('status') == 200:
            candidates.append((r, body))
    if not candidates: raise ValueError('No matching capture; save one real record through UI first')
    request, template = candidates[-1]
    body = prepare(template, args.kind, values, args.owner)
    if not args.apply:
        print(json.dumps({'validated':True,'kind':args.kind,'fields':list(values)})); return
    headers = {k:v for k,v in request['headers'].items() if k.lower().startswith('x-bubble-') or k.lower() in ('content-type','accept','x-requested-with')}
    expression = '(async()=>{const r=await fetch("/workflow/start",{method:"POST",credentials:"same-origin",headers:'+json.dumps(headers)+',body:JSON.stringify('+json.dumps(body,ensure_ascii=False)+')});return JSON.stringify({status:r.status,body:await r.text()});})()'
    response = json.loads(orca(args.page,'eval','--expression',expression)['result'])
    if response['status'] != 200: raise ValueError('HTTP failure; inspect before retry')
    data = decode_body(response['body'])
    record = outcome(data, body['calls'][0], action)
    print(json.dumps({'created_id':record,'kind':args.kind},ensure_ascii=False))
    # ponytail: one write per invocation, no automatic retry; verify by reloading the UI.

if __name__ == '__main__': main()
