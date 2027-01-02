-- Semilla ficticia de desarrollo. No ejecutar en el proyecto compartido edh.
-- Requiere la migración 20270102120000 y usuarios ya creados en un entorno local.
-- Los UUID de abajo son de ejemplo y no corresponden a personas reales.
-- El alta normal usa mercapp.bootstrap_account. Esta semilla no agrega terceros en edh.

-- insert into auth.users (id) values
--   ('00000000-0000-4000-8000-000000000001'),
--   ('00000000-0000-4000-8000-000000000002');

-- select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false);
-- set role authenticated;
-- select * from mercapp.bootstrap_account('Ana Desarrollo', 'Casa de prueba');
