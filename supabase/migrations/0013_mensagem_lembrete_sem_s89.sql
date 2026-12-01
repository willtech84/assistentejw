-- Modelo editável do lembrete para partes sem S-89 (só a designação da data selecionada)
alter table configuracoes
  add column if not exists mensagem_lembrete_sem_s89 text not null default
    E'Olá, {nome}, lembrete: sua parte {designacao} é no dia {data}.\nConfirme ou recuse: {link_confirmacao}';
