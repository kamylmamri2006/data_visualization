-- The five trips the app watches (starting budgets). Fares are then collected by the track-prices edge function.
insert into tracker.watchlist (origin, destination, travel_date, label, budget_usd) values
  ('JFK,LGA,EWR', 'MIA', '2027-02-12', 'NYC → Miami, Presidents'' Day Fri', 150),
  ('JFK,LGA,EWR', 'LAX', '2027-02-12', 'NYC → Los Angeles, Presidents'' Day Fri', 150),
  ('JFK,LGA,EWR', 'ORD', '2027-02-12', 'NYC → Chicago, Presidents'' Day Fri', 150),
  ('JFK,LGA,EWR', 'SFO', '2027-02-12', 'NYC → San Francisco, Presidents'' Day Fri', 150),
  ('JFK,LGA,EWR', 'ATL', '2027-02-12', 'NYC → Atlanta, Presidents'' Day Fri', 150);
