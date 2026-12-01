// Tipos manuais espelhando supabase/migrations/0001_initial_schema.sql
//
// Quando o Supabase CLI estiver disponível localmente, isso pode ser
// substituído por tipos gerados automaticamente via:
//   supabase gen types typescript --project-id <id> > src/lib/database.types.ts

export type Configuracoes = {
  id: string;
  user_id: string;
  congregacao: string;
  circuito: string;
  idioma: string;
  tema: "system" | "light" | "dark";
  notificacoes: boolean;
  importar_automaticamente: boolean;
  monitorar_compartilhamentos: boolean;
  enviar_whatsapp_automaticamente: boolean;
  confirmar_antes_enviar: boolean;
  salvar_historico: boolean;
  backup_automatico: boolean;
  pasta_backup: string;
  telefone_padrao: string;
  mensagem_padrao: string;
  mensagem_designacao_outras: string;
  mensagem_confirmacao_outras: string;
  mensagem_s89: string;
  mensagem_agrupada: string;
  mensagem_lembrete_s89: string;
  mensagem_lembrete_sem_s89: string;
  criado_em: string;
  atualizado_em: string;
}

export type Estudante = {
  id: string;
  user_id: string;
  nome: string;
  nome_pesquisa: string;
  telefone: string;
  email: string;
  endereco: string;
  observacoes: string;
  ativo: boolean;
  recebe_whatsapp: boolean;
  recebe_email: boolean;
  contato_id: string;
  ultimo_envio: string | null;
  criado_em: string;
  atualizado_em: string;
}

export type Reuniao = {
  id: string;
  user_id: string;
  data: string; // YYYY-MM-DD
  semana: string;
  tema: string;
  presidente: string;
  leitor: string;
  oracao_inicial: string;
  oracao_final: string;
  importada: boolean;
  criado_em: string;
  atualizado_em: string;
}

export type Designacao = {
  id: string;
  user_id: string;
  reuniao_id: string | null;
  codigo: string;
  nome: string;
  tipo: string;
  estudante: string;
  estudante_id: string | null;
  ajudante: string;
  data_reuniao: string; // YYYY-MM-DD
  semana: string;
  sala: string;
  numero_parte: string;
  observacoes: string;
  concluida: boolean;
  pdf_enviado: boolean;
  whatsapp_enviado: boolean;
  token_confirmacao: string;
  confirmacao_status: string;
  confirmado_em: string | null;
  substituto_sugerido: string;
  enviado_em: string | null;
  token_s89: string;
  s89_caminho: string;
  pdf_aberto_em: string | null;
  lembrete_leitura_em: string | null;
  criado_em: string;
  atualizado_em: string;
}

export type PdfRecebido = {
  id: string;
  user_id: string;
  nome_arquivo: string;
  caminho_arquivo: string;
  estudante: string;
  estudante_id: string | null;
  telefone: string;
  processado: boolean;
  enviado_whatsapp: boolean;
  recebido_em: string;
  texto_extraido: string | null;
  tipo_detectado: string;
}

export type HistoricoEnvio = {
  id: string;
  user_id: string;
  pdf_id: string | null;
  estudante_id: string | null;
  estudante: string;
  telefone: string;
  mensagem: string;
  sucesso: boolean;
  erro: string;
  enviado_em: string;
  designacao_id: string | null;
  lote_id: string | null;
  tipo_envio: "designacao" | "agrupado" | "lembrete" | "lembrete_s89";
}

export type PushSubscription = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string;
  criado_em: string;
  ultimo_uso: string;
}

export type LoteConfirmacao = {
  id: string;
  user_id: string;
  token: string;
  estudante_id: string | null;
  mes: string; // YYYY-MM
  designacao_ids: string[];
  criado_em: string;
}

export type EventoDesignacao = {
  id: string;
  user_id: string;
  designacao_id: string | null;
  tipo: "pdf_aberto" | "lembrete_leitura" | "lembrete_semanal";
  criado_em: string;
}

// Shape mínimo para satisfazer o generic do supabase-js (GenericSchema)
// sem depender de codegen. Cada tabela é tratada como Row = Insert =
// Update por simplicidade (os campos com default cobrem os casos de
// insert parcial na prática).
//
// Quando o Supabase CLI estiver disponível localmente, isso pode ser
// substituído por tipos gerados automaticamente via:
//   supabase gen types typescript --project-id <id> > src/lib/database.types.ts
type Tables<T> = {
  Row: T;
  Insert: Partial<T>;
  Update: Partial<T>;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      configuracoes: Tables<Configuracoes>;
      estudantes: Tables<Estudante>;
      reunioes: Tables<Reuniao>;
      designacoes: Tables<Designacao>;
      pdfs_recebidos: Tables<PdfRecebido>;
      historico_envios: Tables<HistoricoEnvio>;
      push_subscriptions: Tables<PushSubscription>;
      lotes_confirmacao: Tables<LoteConfirmacao>;
      eventos_designacao: Tables<EventoDesignacao>;
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
