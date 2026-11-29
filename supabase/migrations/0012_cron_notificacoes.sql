-- Agendamentos das notificações. Brasil sem horário de verão desde 2019:
-- segunda 07:00 de Brasília = 10:00 UTC.
-- SUBSTITUA SEU-PROJETO e SUA-SERVICE-ROLE-KEY antes de rodar (não commitar a chave).

select cron.schedule('s89-nao-abertos', '0 * * * *', $$
  select net.http_post(
    url := 'https://SEU-PROJETO.supabase.co/functions/v1/notificacoes-agendadas',
    headers := jsonb_build_object('Authorization','Bearer SUA-SERVICE-ROLE-KEY','Content-Type','application/json'),
    body := '{"modo":"leitura"}'::jsonb);
$$);

select cron.schedule('confirmacoes-segunda-7h', '0 10 * * 1', $$
  select net.http_post(
    url := 'https://SEU-PROJETO.supabase.co/functions/v1/notificacoes-agendadas',
    headers := jsonb_build_object('Authorization','Bearer SUA-SERVICE-ROLE-KEY','Content-Type','application/json'),
    body := '{"modo":"semanal"}'::jsonb);
$$);
