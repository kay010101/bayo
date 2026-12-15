delete from reviews where id in ('00000000-0000-4000-8000-0000000be001', '00000000-0000-4000-8000-0000000be002');
update orders set courier_id = null where courier_id = '00000000-0000-4000-8000-00000000c0de';
delete from couriers where id = '00000000-0000-4000-8000-00000000c0de';
