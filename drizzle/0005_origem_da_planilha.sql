CREATE TABLE "importacao_origem" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recorrencia_id" uuid,
	"compra_id" uuid,
	CONSTRAINT "importacao_origem_recorrencia_id_unique" UNIQUE("recorrencia_id"),
	CONSTRAINT "importacao_origem_compra_id_unique" UNIQUE("compra_id"),
	CONSTRAINT "importacao_origem_um_so" CHECK (num_nonnulls("importacao_origem"."recorrencia_id", "importacao_origem"."compra_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "importacao_origem" ADD CONSTRAINT "importacao_origem_recorrencia_id_recorrencia_id_fk" FOREIGN KEY ("recorrencia_id") REFERENCES "public"."recorrencia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "importacao_origem" ADD CONSTRAINT "importacao_origem_compra_id_compra_parcelada_id_fk" FOREIGN KEY ("compra_id") REFERENCES "public"."compra_parcelada"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Backfill das compras: `criado_em` e `importada_em` recebem o mesmo `now()` da
-- transação da importação, então a igualdade é exata.
INSERT INTO "importacao_origem" ("compra_id")
SELECT c."id" FROM "compra_parcelada" c
WHERE EXISTS (SELECT 1 FROM "importacao" i WHERE i."importada_em" = c."criado_em");--> statement-breakpoint
-- Backfill dos fixos: o banco não guardou a origem. A importação sempre criou o
-- fixo com vencimento no dia 1 e início no mês importado; o resto conta como
-- feito à mão, e por isso nunca sai num reenvio.
INSERT INTO "importacao_origem" ("recorrencia_id")
SELECT r."id" FROM "recorrencia" r
WHERE r."dia_vencimento" = 1
  AND EXISTS (SELECT 1 FROM "importacao" i WHERE i."competencia" = r."competencia_inicio");
