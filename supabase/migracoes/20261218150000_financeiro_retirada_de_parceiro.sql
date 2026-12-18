-- 18/12/2026 (Tiago: "por mais que o Naor não é sócio, quero o card dele aqui também... lançar retiradas, registrar aportes"):
-- aporte e retirada de parceiro que não é sócio ficam com socio_id vazio e pago_por = código do parceiro.
alter table public.fin_lancamentos drop constraint if exists fin_socio_obrigatorio;
alter table public.fin_lancamentos add constraint fin_socio_obrigatorio check (
  tipo <> all (array['aporte', 'retirada', 'devolucao'])
  or socio_id is not null
  or (tipo in ('aporte', 'retirada') and pago_por is not null)
);
