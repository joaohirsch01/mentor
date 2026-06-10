import { NextResponse } from "next/server";

export interface LiveColumn {
  name: string;
  type: string;
  nullable: boolean;
  pk: boolean;
  fk?: string;
}

export interface LiveTable {
  name: string;
  columns: LiveColumn[];
}

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey  = process.env.SUPABASE_SERVICE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 500 });
  }

  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Accept-Profile": "information_schema",
  };

  try {
    // colunas de todas as tabelas públicas
    const colsRes = await fetch(
      `${supabaseUrl}/rest/v1/columns?table_schema=eq.public&select=table_name,column_name,data_type,is_nullable,ordinal_position&order=table_name.asc,ordinal_position.asc`,
      { headers }
    );
    if (!colsRes.ok) throw new Error(`columns: ${colsRes.status}`);
    const cols: Array<{
      table_name: string; column_name: string;
      data_type: string; is_nullable: string; ordinal_position: number;
    }> = await colsRes.json();

    // primary keys
    const pkRes = await fetch(
      `${supabaseUrl}/rest/v1/key_column_usage?select=table_name,column_name,constraint_name&table_schema=eq.public`,
      { headers }
    );
    const pkRaw: Array<{ table_name: string; column_name: string; constraint_name: string }> =
      pkRes.ok ? await pkRes.json() : [];

    // table_constraints para filtrar só PKs
    const tcRes = await fetch(
      `${supabaseUrl}/rest/v1/table_constraints?select=constraint_name,constraint_type&table_schema=eq.public&constraint_type=eq.PRIMARY KEY`,
      { headers }
    );
    const tcRaw: Array<{ constraint_name: string; constraint_type: string }> =
      tcRes.ok ? await tcRes.json() : [];
    const pkConstraints = new Set(tcRaw.map(r => r.constraint_name));
    const pkCols = new Set(
      pkRaw.filter(r => pkConstraints.has(r.constraint_name))
           .map(r => `${r.table_name}.${r.column_name}`)
    );

    // foreign keys via referential_constraints + key_column_usage
    const fkTcRes = await fetch(
      `${supabaseUrl}/rest/v1/table_constraints?select=constraint_name,table_name&table_schema=eq.public&constraint_type=eq.FOREIGN KEY`,
      { headers }
    );
    const fkTcRaw: Array<{ constraint_name: string; table_name: string }> =
      fkTcRes.ok ? await fkTcRes.json() : [];

    const fkColsRes = await fetch(
      `${supabaseUrl}/rest/v1/key_column_usage?select=constraint_name,column_name,table_name&table_schema=eq.public`,
      { headers }
    );
    const fkColsRaw: Array<{ constraint_name: string; column_name: string; table_name: string }> =
      fkColsRes.ok ? await fkColsRes.json() : [];

    const fkRefRes = await fetch(
      `${supabaseUrl}/rest/v1/referential_constraints?select=constraint_name,unique_constraint_name&constraint_schema=eq.public`,
      { headers }
    );
    const fkRefRaw: Array<{ constraint_name: string; unique_constraint_name: string }> =
      fkRefRes.ok ? await fkRefRes.json() : [];

    // uniqueConstraint → table que ela pertence
    const ucTcRes = await fetch(
      `${supabaseUrl}/rest/v1/table_constraints?select=constraint_name,table_name&table_schema=eq.public`,
      { headers }
    );
    const ucTcRaw: Array<{ constraint_name: string; table_name: string }> =
      ucTcRes.ok ? await ucTcRes.json() : [];
    const ucToTable = Object.fromEntries(ucTcRaw.map(r => [r.constraint_name, r.table_name]));

    // monta mapa fk: "table.column" → referenced_table
    const fkMap: Record<string, string> = {};
    for (const fkTc of fkTcRaw) {
      const col = fkColsRaw.find(r => r.constraint_name === fkTc.constraint_name && r.table_name === fkTc.table_name);
      const ref = fkRefRaw.find(r => r.constraint_name === fkTc.constraint_name);
      if (col && ref) {
        const refTable = ucToTable[ref.unique_constraint_name];
        if (refTable) fkMap[`${fkTc.table_name}.${col.column_name}`] = refTable;
      }
    }

    // agrupa colunas por tabela
    const tablesMap: Record<string, LiveTable> = {};
    for (const col of cols) {
      if (!tablesMap[col.table_name]) tablesMap[col.table_name] = { name: col.table_name, columns: [] };
      const key = `${col.table_name}.${col.column_name}`;
      tablesMap[col.table_name].columns.push({
        name:     col.column_name,
        type:     col.data_type.toUpperCase().replace("CHARACTER VARYING", "TEXT").replace("TIMESTAMP WITH TIME ZONE", "TIMESTAMPTZ"),
        nullable: col.is_nullable === "YES",
        pk:       pkCols.has(key),
        fk:       fkMap[key],
      });
    }

    const tables = Object.values(tablesMap).filter(t => !t.name.startsWith("_"));
    return NextResponse.json({ tables, synced_at: new Date().toISOString() });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
