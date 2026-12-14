-- Row count of every table and the sums of its money columns (amount, total, paid, price, fee). Run before and after a release; diff the two outputs.
\pset tuples_only on
\pset format unaligned
select string_agg(format('select %L as t, count(*)::text as n%s from %I', table_name,
  coalesce((select ', ' || string_agg(format('coalesce(sum(%I),0)::text', column_name), ' || ''/'' || ' order by column_name)
            from information_schema.columns c where c.table_schema='public' and c.table_name=t.table_name
              and c.data_type='numeric' and c.column_name ~ '(amount|total|paid|price|fee)'), ', ''''') || ' as sums',
  table_name), ' union all ') || ' order by 1'
from information_schema.tables t where table_schema='public' and table_type='BASE TABLE' and table_name <> 'flyway_schema_history'
\gexec
