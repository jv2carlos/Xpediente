alter table public."Consentidos_BP" add constraint consentido_postor_completo
check (ruc_destinatario is not null and nullif(btrim(razon_social),'') is not null
  and monto_adjudicado_s is not null and fecha_adjudicado is not null
  and fecha_consentido is not null and fecha_probable_formalizacion is not null) not valid;