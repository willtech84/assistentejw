-- Fluxo de envio: rastreio do S-89, mensagens editáveis, lote de confirmação
-- agrupado, registro de eventos e histórico ligado à designação.

-- Designações: rastreio do S-89
alter table designacoes
  add column if not exists enviado_em timestamptz,
  add column if not exists token_s89 uuid not null default gen_random_uuid(),
  add column if not exists s89_caminho text not null default '',
  add column if not exists pdf_aberto_em timestamptz,
  add column if not exists lembrete_leitura_em timestamptz;
create unique index if not exists idx_designacoes_token_s89 on designacoes(token_s89);

-- Modelos de mensagem editáveis
alter table configuracoes
  add column if not exists mensagem_s89 text not null default
    E'Olá, {nome}, esta é sua designação {designacao} para {data}, contate seu ajudante para treinar sua parte.\n\nS-89: {link_s89}\nConfirme se fará a parte: {link_confirmacao}',
  add column if not exists mensagem_agrupada text not null default
    E'Olá, {nome}, essas são suas designações:\n{designacoes}\n\nConfirme aqui: {link_confirmacao}',
  add column if not exists mensagem_lembrete_s89 text not null default
    E'Olá, {nome}, lembrete: sua parte {designacao} é no dia {data}.\nS-89: {link_s89}\nConfirme ou recuse: {link_confirmacao}';

-- Um link para todas as designações da pessoa no mês
create table if not exists lotes_confirmacao (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  estudante_id uuid references estudantes(id) on delete set null,
  mes text not null, -- YYYY-MM
  designacao_ids uuid[] not null,
  criado_em timestamptz not null default now()
);
alter table lotes_confirmacao enable row level security;
create policy "own rows" on lotes_confirmacao for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Registro de eventos: pdf_aberto | lembrete_leitura | lembrete_semanal
create table if not exists eventos_designacao (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  designacao_id uuid references designacoes(id) on delete cascade,
  tipo text not null,
  criado_em timestamptz not null default now()
);
create index if not exists idx_eventos_user on eventos_designacao(user_id, criado_em desc);
alter table eventos_designacao enable row level security;
create policy "own rows" on eventos_designacao for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Histórico ligado à designação
alter table historico_envios
  add column if not exists designacao_id uuid references designacoes(id) on delete set null,
  add column if not exists lote_id uuid references lotes_confirmacao(id) on delete set null,
  add column if not exists tipo_envio text not null default 'designacao'; -- designacao | agrupado | lembrete | lembrete_s89

-- Sobrescrever o S-89 ao reenviar (a 0002 não tinha permissão de update)
create policy "usuarios atualizam seus proprios pdfs"
  on storage.objects for update
  using (bucket_id = 'pdfs' and (storage.foldername(name))[1] = auth.uid()::text);
