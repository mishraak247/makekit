#!/usr/bin/env python3
"""Build MakeKit's repository snapshot entirely from GitHub's public search metadata."""
import argparse
import datetime as dt
import json
import os
from pathlib import Path
import re
import sys
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

REPO = Path(__file__).resolve().parent.parent
# SPDX identifiers used by OSI-approved licenses as exposed by GitHub.
LICENSES = set("""MIT MIT-0 Apache-2.0 BSD-2-Clause BSD-3-Clause BSD-3-Clause-Clear 0BSD ISC MPL-2.0
EPL-1.0 EPL-2.0 EUPL-1.1 EUPL-1.2 BSL-1.0 Unlicense Zlib PostgreSQL
Artistic-2.0 Unicode-DFS-2016 OFL-1.1 GPL-2.0 GPL-2.0-only GPL-2.0-or-later GPL-3.0
GPL-3.0-only GPL-3.0-or-later LGPL-2.1 LGPL-2.1-only LGPL-2.1-or-later LGPL-3.0 LGPL-3.0-only
LGPL-3.0-or-later AGPL-3.0 AGPL-3.0-only AGPL-3.0-or-later""".split())
TOPICS = {
 'frontend': ('Front end', 'react vue svelte web-components css frontend angular nextjs tailwindcss'),
 'backend': ('Back end', 'web-framework rest-api backend graphql spring-boot fastapi django rails aspnet-core'),
 'data': ('Data engineering', 'data-engineering data-processing data-analysis etl dataframe analytics streaming-data parquet'),
 'databases': ('Databases', 'database sql sqlite postgresql mysql key-value-store orm search-engine'),
 'dev-infra': ('Developer infrastructure', 'devops infrastructure-as-code ci-cd build-system docker kubernetes compiler terminal'),
 'docs': ('Documentation', 'documentation static-site-generator markdown documentation-tool api-documentation mdx technical-writing'),
 'testing': ('Testing', 'testing testing-tools test-framework unit-testing integration-testing test-automation playwright selenium'),
 'desktop': ('Desktop', 'desktop-application electron qt gtk tauri x11 linux-desktop'),
 'mobile': ('Mobile', 'android ios flutter react-native swiftui kotlin-multiplatform mobile-app jetpack-compose'),
 'media': ('Media', 'image-processing audio video ffmpeg music-player graphics media-player photography'),
 'maps': ('Maps and geospatial', 'gis geospatial mapping openstreetmap geojson cartography mapbox leaflet'),
 'science': ('Science and math', 'scientific-computing numerical-methods mathematics simulation statistics astronomy computational-science visualization'),
 'business': ('Small business', 'inventory-management invoicing accounting crm erp project-management helpdesk ecommerce scheduling point-of-sale'),
 'ai': ('AI and agents', 'local-llm ai-agents llm-evaluation agent-framework machine-learning mlops generative-ai llmops inference-server'),
}
# Conservative metadata triage. No projects about intrusion, malware, offensive security,
# weapons, or datasets intended to enable harms. No claim of a source-code audit.
EXCLUDE = re.compile(r'(?ix)(?:\b(?:exploit\w*|vulnerabilit\w*|pentest\w*|reverse[- ]engineer\w*|'
 r'offensive[- ]security|ethical[- ]hack\w*|hack(?:ing|tool\w*|er\w*)|red[- ]team\w*|blue[- ]team\w*|'
 r'brute[- ]force|crack(?:ing|er\w*)|malware|ransomware|spyware|keylogger\w*|botnet\w*|'
 r'credential[- ](?:steal\w*|dump\w*)|phish\w*|captcha[- ](?:bypass|solver)|'
 r'ddos|c2[- ]framework|command[- ]and[- ]control|payload[- ]generator|obfuscat\w*|'
 r'metasploit|cobalt[- ]strike|nmap|sqlmap|burp[- ]suite|bloodhound|mimikatz|hydra|'
 r'bot[- ]mitigation|anti[- ]bot[- ]bypass|undetected[- ]chromedriver|selenium[- ]stealth|uncensored|jailbreak\w*|tor[- ]proxy|residential[- ]prox\w*|password[- ]attack\w*|antivirus|osint|forensic\w*|'
 r'cybersecurity|web[- ]security|security[- ](?:scanner|research|toolkit|auditing|testing)|'
 r'firearm\w*|ballistic\w*|weapon\w*|missile\w*|attack[- ]drone\w*|bomb\w*|ammunition|'
 r'nude|porn\w*|nsfw|deepfake\w*|piracy|pirate\w*|cheat\w*|stresser|'
 r'surveillance|vital[- ]sign[- ]monitor\w*|wifi[- ]sensing|through[- ]wall|cryp(tocurrency|tominer)|blockchain|bioweapon\w*|gain[- ]of[- ]function|dna[- ]synthesis|pathogen[- ]engineer\w*|viral[- ]engineer\w*)\b)')
TOXIC_PREFIX = re.compile(r'(?i)\b(?:free[- ]nitro|rom[- ]hack\w*|game[- ]hack\w*|cheat[- ]engine|unknowncheats|'
 r'cracked[- ]software|obfuscator|exploitdb|vx-underground|'
 r'telegram[- ]spam|deauth\w*|rat[- ]tool\w*|active[- ]recon|mass[- ]scan\w*)\b')
DENY_NAMES = {'kubeshark/kubeshark','getsops/sops','ruvnet/ruview','apache/shiro'}
DENY_TOPICS = {'pentesting','penetration-testing','exploit','cybersecurity','offensive-security',
               'reverse-engineering','security-tools','security-tool','wireless-sensing','surveillance',
               'threat-intelligence','malware-analysis','vulnerability-scanner','exploit-development'}
VALID_NAME = re.compile(r'^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})/[A-Za-z0-9_][A-Za-z0-9_.-]{0,99}$')
VALID_TOPIC = re.compile(r'^[a-z0-9][a-z0-9-]{0,49}$')
ISO = re.compile(r'^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$')
CLEAN = re.compile(r'[\x00-\x1f\x7f-\x9f\u061c\u202a-\u202e\u2066-\u2069]+')

def risky(name, description, topics):
    haystack = ' '.join([re.sub(r'[-_.]+', ' ', name), description, *topics])
    return (name.casefold() in DENY_NAMES or any(x in DENY_TOPICS for x in topics)
            or EXCLUDE.search(haystack) or TOXIC_PREFIX.search(haystack))

def simplify(item, category, topic):
    name = item.get('full_name', '')
    rawdesc = item.get('description') or ''
    all_topics = item.get('topics') or []
    license_ = (item.get('license') or {}).get('spdx_id')
    repo_id = item.get('id')
    if (item.get('visibility') != 'public' or item.get('private') is not False or item.get('archived') is not False
            or item.get('fork') is not False or item.get('disabled') is not False or license_ not in LICENSES
            or not isinstance(repo_id, int) or not VALID_NAME.fullmatch(name) or not rawdesc.strip()
            or topic not in all_topics or item.get('html_url') != f'https://github.com/{name}'
            or not isinstance(item.get('stargazers_count'), int) or item['stargazers_count'] < 100):
        return None
    if risky(name,rawdesc,all_topics):
        return None
    pushed = item.get('pushed_at') or ''
    return dict(id=repo_id, fullName=name, description=CLEAN.sub(' ', rawdesc).strip()[:220],
                url=f'https://github.com/{name}', category=category, subcategory=topic.replace('-', ' ').title(),
                language=CLEAN.sub(' ', item['language']).strip()[:40] if item.get('language') else None,
                stars=item['stargazers_count'], license=license_,
                topics=sorted(set(x for x in all_topics if VALID_TOPIC.fullmatch(x)))[:14],
                pushedAt=pushed if ISO.fullmatch(pushed) else None)

def get_search(topic, page, token):
    # Use reasonably popular projects, with results capped by query page.
    q = f'topic:{topic} stars:>=100 fork:false archived:false is:public'
    headers = {'Accept': 'application/vnd.github+json', 'User-Agent': 'MakeKit-repo-index/1.0',
               'X-GitHub-Api-Version': '2022-11-28'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    params = urlencode({'q':q,'sort':'stars','order':'desc','per_page':100,'page':page})
    times = [3, 8, 15, 30, 60]
    for delay in times:
        try:
            with urlopen(Request('https://api.github.com/search/repositories?'+params, headers=headers),timeout=35) as reply:
                data=json.load(reply)
                if not isinstance(data.get('items'),list):
                    raise ValueError('Unexpected GitHub response.')
                if data.get('incomplete_results'):
                    print(f'Warning: GitHub returned an incomplete {topic} page.',file=sys.stderr,flush=True)
                rem = reply.headers.get('X-RateLimit-Remaining')
                reset = reply.headers.get('X-RateLimit-Reset')
                return data['items'], (int(reset)+1 if rem=='0' and reset else 0)
        except HTTPError as error:
            if error.code not in {403,408,429,500,502,503,504}:
                raise
            h=error.headers
            if h.get('Retry-After'):
                delay=max(delay,int(h['Retry-After']))
            if h.get('X-RateLimit-Remaining')=='0' and h.get('X-RateLimit-Reset'):
                delay=max(delay,int(h['X-RateLimit-Reset'])-time.time()+1)
            elif error.code in {403,429} and not h.get('Retry-After'):
                delay=max(delay,60) # secondary rate limit
            print(f'GitHub HTTP {error.code}. Retrying in {delay:.0f}s.',file=sys.stderr,flush=True)
        except (URLError, TimeoutError):
            print(f'Search connection failed. Retrying in {delay}s.',file=sys.stderr,flush=True)
        time.sleep(max(1,delay))
    raise RuntimeError(f'Repeated GitHub errors requesting {topic} page {page}.')

def validate(data):
    cats = {a['id']: a for a in data['categories']}
    repos = data['repos']
    assert data['schemaVersion'] == 1 and data['count'] == len(repos)
    assert len({r['id'] for r in repos}) == len(repos)
    assert len({r['fullName'].casefold() for r in repos}) == len(repos)
    assert set(cats) == set(TOPICS)
    for r in repos:
        assert r['category'] in cats and VALID_NAME.fullmatch(r['fullName']) and isinstance(r['subcategory'],str) and r['subcategory']
        assert r['url'] == f"https://github.com/{r['fullName']}"
        assert r['license'] in LICENSES and len(r['description']) <= 220
        assert not risky(r['fullName'],r['description'],r['topics'])
        assert isinstance(r['stars'],int) and r['stars'] >= 100
    assert all(x['count']==sum(y['category']==x['id'] for y in repos) for x in cats.values())

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--target',type=int,default=2000,help='Target across all categories (default 2,000).')
    parser.add_argument('--resume',action='store_true',help='Continue from an earlier partial snapshot, if present.')
    parser.add_argument('--output',type=Path,default=REPO/'repo-index.json')
    parser.add_argument('--check',action='store_true',help='Check existing output without API requests.')
    args=parser.parse_args()
    if args.check:
        data=json.loads(args.output.read_text(encoding='utf-8'));validate(data)
        if data['count'] != args.target:
            raise ValueError(f"Index has {data['count']} entries; expected {args.target}.")
        print(data['count'], {x['id']:x['count'] for x in data['categories']})
        return
    if not len(TOPICS)<=args.target<=len(TOPICS)*300:
        parser.error('--target must be between one and 300 entries per category')
    cap = dict((k, args.target//len(TOPICS)+int(i<args.target%len(TOPICS))) for i,k in enumerate(TOPICS))
    token=os.environ.get('GH_TOKEN') or os.environ.get('GITHUB_TOKEN')
    count={key:0 for key in TOPICS}
    seen_ids,seen_names=set(),set()
    subgroup_limit={'ai':60,'business':50}
    subcount={}
    def group_allow(r):
        key=(r['category'],r['subcategory'])
        return subcount.get(key,0)<subgroup_limit.get(key[0],300)
    def group_add(r):
        key=(r['category'],r['subcategory'])
        subcount[key]=subcount.get(key,0)+1
    rows=[]
    checkpoint = args.output.with_suffix('.checkpoint')
    completed=set()
    if args.resume and args.output.is_file():
        for r in json.loads(args.output.read_text(encoding='utf-8'))['repos']:
            c=r['category']
            if c not in cap or count[c]>=cap[c] or risky(r['fullName'],r['description'],r['topics']) or r['license'] not in LICENSES:
                continue
            r.setdefault('subcategory',TOPICS[c][1].split()[0].replace('-',' ').title())
            if not group_allow(r):
                continue
            group_add(r)
            rows.append(r);count[c]+=1
            seen_ids.add(r['id']);seen_names.add(r['fullName'].casefold())
        if checkpoint.is_file():
            completed=set(tuple(x) for x in json.loads(checkpoint.read_text(encoding='utf-8')))
        elif rows:
            completed={(k, TOPICS[k][1].split()[0], 1) for k in TOPICS if count[k]}
    reset=0
    def save():
        data=dict(schemaVersion=1,checkedAt=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
                  source='GitHub REST API /search/repositories',count=len(rows),
                  categories=[dict(id=k,label=v[0],count=count[k]) for k,v in TOPICS.items()],
                  repos=sorted(rows,key=lambda r:(-r['stars'],r['fullName'].lower(),r['id'])))
        validate(data)
        temp=args.output.with_suffix('.tmp')
        temp.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
        temp.replace(args.output)
        checkpoint.write_text(json.dumps(sorted(completed))+'\n',encoding='utf-8')
    # Rotate categories before going deeper into any particular topic.
    for depth in range(14):
        for cat, (_, topic_list) in TOPICS.items():
            if count[cat]>=cap[cat]:
                continue
            topics=topic_list.split()
            topic=topics[depth%len(topics)]
            page=depth//len(topics)+1
            if (cat,topic,page) in completed:
                continue
            if reset>time.time():
                time.sleep(reset-time.time())
            started=time.monotonic()
            items, reset=get_search(topic,page,token)
            for item in items:
                repo=simplify(item,cat,topic)
                if repo is None or not group_allow(repo) or repo['id'] in seen_ids or repo['fullName'].casefold() in seen_names:
                    continue
                seen_ids.add(repo['id']);seen_names.add(repo['fullName'].casefold())
                group_add(repo)
                rows.append(repo);count[cat]+=1
                if count[cat]>=cap[cat]:
                    break
            print(f'{cat}: {count[cat]}/{cap[cat]} from {topic} p{page}. Total: {len(rows)}',flush=True)
            completed.add((cat,topic,page))
            save()
            # The public unauthenticated search budget is 10 requests per minute.
            time.sleep(max(0,(2.2 if token else 6.4)-(time.monotonic()-started)))
        if all(count[k]>=cap[k] for k in cap):
            break
    if any(count[k]<cap[k] for k in cap):
        raise RuntimeError(f'Incomplete per-category quota: {count}')
    checkpoint.unlink(missing_ok=True)
    print(f'Verified {len(rows)} unique public repositories: {args.output}')
if __name__=='__main__':
    main()
