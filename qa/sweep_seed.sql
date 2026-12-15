-- Temporary demo data so the sweep screenshots show couriers and reviews. Undo with sweep_unseed.sql.
insert into couriers (id, store_id, name, phone, token) values
  ('00000000-0000-4000-8000-00000000c0de', '5996f326-02f1-4229-a2e0-4e41820df2fe', 'جاسم محمد', '9647801234500', 'qaSweepCourierToken00000000001');
update orders set courier_id = '00000000-0000-4000-8000-00000000c0de' where ref = 'VY9AK9';
insert into reviews (id, store_id, product_id, order_id, rating, body, author, status) values
  ('00000000-0000-4000-8000-0000000be001', '5996f326-02f1-4229-a2e0-4e41820df2fe', '5a0ac322-925b-4ff6-b7a7-778497656d35',
   (select id from orders where ref = 'VY9AK9'), 5, 'ريحته تبقى طول اليوم، والتغليف حلو', 'مريم', 'published'),
  ('00000000-0000-4000-8000-0000000be002', '5996f326-02f1-4229-a2e0-4e41820df2fe', 'e21e5899-3b32-40bf-accf-6668918d121b',
   (select id from orders where ref = 'SWGZZF'), 4, 'القماش زين بس المقاس شوية كبير', 'نور', 'pending');
