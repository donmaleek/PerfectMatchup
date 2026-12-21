"""Builds the site's sub-pages: wraps each file in site-src/pages/ in the home page's shared head, icons, nav and footer.
Run after changing the nav or footer in site/index.html:  python3 site-src/build.py"""
import pathlib, re, sys

SITE = pathlib.Path(__file__).resolve().parent.parent / 'site'
SRC = pathlib.Path(__file__).parent / "pages"
home = (SITE / 'index.html').read_text()

head = home[:home.index('</head>')]
sprite = home[home.index('<svg width="0" height="0"'):home.index('</svg>', home.index('<svg width="0" height="0"')) + 6]
nav = home[home.index('<header class="nav"'):home.index('<main>')]
foot = home[home.index('<footer class="foot">'):home.index('</footer>') + 9]

PAGES = {
    'how-it-works': ('How it works | Perfect Matchup', 'From the first like to the first date: how Perfect Matchup matches you, gets you talking and gets you out the door.'),
    'vibe-check': ('Vibe check | Perfect Matchup', 'Eight quick questions, sixty seconds. See who you would click with, and why.'),
    'features': ('Features | Perfect Matchup', 'Prompts you can like, opening moves, real compatibility scores, daily picks, date plans and safety built in.'),
    'safety': ('Safety | Perfect Matchup', 'How Perfect Matchup keeps members safe, and how to date safely before, during and after you meet.'),
    'faq': ('FAQ | Perfect Matchup', 'Answers to common questions about Perfect Matchup: matching, chats, safety, privacy and your account.'),
    'pricing': ('Pricing | Perfect Matchup', 'Free to match, for good. Plus for more reach, and Black Ops for discreet, matchmaker-assisted dating. Pay with M-Pesa or card.'),
    'black-ops': ('Black Ops | Perfect Matchup', 'Discreet, assisted dating: a personal matchmaker, three hand-picked introductions a week, and total discretion. By application.'),
}

for slug, (title, desc) in PAGES.items():
    body = (SRC / f'{slug}.html').read_text()
    # <!-- from-home:CLASS --> pulls that section in from the home page, so both stay in step.
    def section(m):
        start = home.index(f'<section class="{m.group(1)}"')
        return home[start:home.index('</section>', start) + 10]
    body = re.sub(r'<!-- from-home:(\S+) -->', section, body)
    h = head
    h = re.sub(r'<title>.*?</title>', f'<title>{title}</title>', h)
    h = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{desc}">', h)
    h = re.sub(r'<meta property="og:title" content="[^"]*">', f'<meta property="og:title" content="{title}">', h)
    h = re.sub(r'<meta property="og:description" content="[^"]*">', f'<meta property="og:description" content="{desc}">', h)
    h = h.replace('<link rel="stylesheet" href="/home.css">', '<link rel="stylesheet" href="/home.css">\n<link rel="stylesheet" href="/pages.css">')
    page = (f'{h}</head>\n<body class="home sub page-{slug}">\n<div class="grain" aria-hidden="true"></div>\n{sprite}\n\n{nav}<main>\n{body.strip()}\n</main>\n\n{foot}\n'
            '<script src="/site.js"></script>\n<script src="/home.js"></script>\n<script src="/pages.js"></script>\n</body>\n</html>\n')
    (SITE / f'{slug}.html').write_text(page)
    print('wrote', slug)
