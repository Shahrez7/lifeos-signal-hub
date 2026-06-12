
insert into public.sources (name, kind, url, config, enabled) values
  ('arXiv cs.AI (recent)', 'arxiv', 'http://export.arxiv.org/api/query?search_query=cat:cs.AI&sortBy=submittedDate&sortOrder=descending&max_results=40', '{}'::jsonb, true),
  ('arXiv cs.LG (recent)', 'arxiv', 'http://export.arxiv.org/api/query?search_query=cat:cs.LG&sortBy=submittedDate&sortOrder=descending&max_results=40', '{}'::jsonb, true),
  ('GitHub trending — AI/ML', 'github', 'https://api.github.com/search/repositories?q=topic:llm+OR+topic:agents+OR+topic:ai+pushed:>2025-01-01&sort=stars&order=desc&per_page=30', '{}'::jsonb, true),
  ('Hacker News front page', 'hackernews', 'https://hacker-news.firebaseio.com/v0/topstories.json', '{"limit":40}'::jsonb, true),
  ('Simon Willison RSS', 'rss', 'https://simonwillison.net/atom/everything/', '{}'::jsonb, true)
on conflict do nothing;
