-- 17/12/2026 (Naor: "o cara depositou, entrou na GlobalFly, tem que ir lá mandar o sentido de compra pro Facebook, pra otimizar
-- as campanhas por depósito, pra FTD"). A campanha "GF | Naor | FTD (Compra)" é de site e só conta Compra do site; o FTD do
-- WhatsApp ia como evento de "chat" e a Meta não somava. Para mandar a Compra como evento do site, a Meta pede o navegador da
-- pessoa (aparelho, IP, fbp/fbc). Esta tabela guarda isso de cada visitante do quiz do /trafego (meta-conversoes grava a cada
-- evento do quiz) e a nicochat-marcos lê na hora do FTD. Só o servidor lê e grava (RLS sem política).

create table if not exists public.meta_visitantes (
  marca text not null,
  parceiro text not null,
  visitante text not null,
  fbp text,
  fbc text,
  ip text,
  ua text,
  pagina text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  primary key (marca, parceiro, visitante)
);
alter table public.meta_visitantes enable row level security;
create index if not exists meta_visitantes_atualizado on public.meta_visitantes (atualizado_em);
