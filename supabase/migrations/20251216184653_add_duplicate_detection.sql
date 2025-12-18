/*
  # Add Duplicate Detection for Customers

  1. Extensions
    - Enable pg_trgm extension for fuzzy text matching
  
  2. Functions
    - `find_duplicate_customers()` - Returns groups of potentially duplicate customers
    - Uses similarity matching on names, exact matches on email/phone, and postcode matching
  
  3. Notes
    - Duplicates are identified based on:
      - Similar names (using trigram similarity)
      - Exact email match
      - Exact phone match
      - Same postcode
    - Results are grouped by similarity clusters
*/

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE OR REPLACE FUNCTION find_duplicate_customers()
RETURNS TABLE (
  customer_ids uuid[],
  names text[],
  emails text[],
  phones text[],
  postcodes text[],
  data_sources text[],
  match_reason text,
  confidence numeric
) AS $$
BEGIN
  RETURN QUERY
  WITH duplicates AS (
    SELECT 
      c1.id as id1,
      c2.id as id2,
      c1.name as name1,
      c2.name as name2,
      c1.email as email1,
      c2.email as email2,
      c1.phone as phone1,
      c2.phone as phone2,
      c1.postcode as postcode1,
      c2.postcode as postcode2,
      c1.data_source as source1,
      c2.data_source as source2,
      CASE
        WHEN c1.email IS NOT NULL AND c2.email IS NOT NULL AND LOWER(c1.email) = LOWER(c2.email) THEN 'Same email'
        WHEN c1.phone IS NOT NULL AND c2.phone IS NOT NULL AND c1.phone = c2.phone THEN 'Same phone'
        WHEN similarity(LOWER(c1.name), LOWER(c2.name)) > 0.7 AND c1.postcode = c2.postcode THEN 'Similar name + same postcode'
        WHEN similarity(LOWER(c1.name), LOWER(c2.name)) > 0.85 THEN 'Very similar name'
      END as reason,
      CASE
        WHEN c1.email IS NOT NULL AND c2.email IS NOT NULL AND LOWER(c1.email) = LOWER(c2.email) THEN 0.95
        WHEN c1.phone IS NOT NULL AND c2.phone IS NOT NULL AND c1.phone = c2.phone THEN 0.90
        WHEN similarity(LOWER(c1.name), LOWER(c2.name)) > 0.7 AND c1.postcode = c2.postcode THEN 0.85
        WHEN similarity(LOWER(c1.name), LOWER(c2.name)) > 0.85 THEN 0.80
        ELSE 0
      END as conf
    FROM customers c1
    CROSS JOIN customers c2
    WHERE c1.id < c2.id
      AND (
        (c1.email IS NOT NULL AND c2.email IS NOT NULL AND LOWER(c1.email) = LOWER(c2.email))
        OR (c1.phone IS NOT NULL AND c2.phone IS NOT NULL AND c1.phone = c2.phone)
        OR (similarity(LOWER(c1.name), LOWER(c2.name)) > 0.7 AND c1.postcode = c2.postcode)
        OR (similarity(LOWER(c1.name), LOWER(c2.name)) > 0.85)
      )
  ),
  grouped AS (
    SELECT 
      ARRAY_AGG(DISTINCT id1 ORDER BY id1) || ARRAY_AGG(DISTINCT id2 ORDER BY id2) as ids,
      reason,
      MAX(conf) as confidence
    FROM duplicates
    GROUP BY reason, 
      CASE 
        WHEN reason = 'Same email' THEN email1
        WHEN reason = 'Same phone' THEN phone1
        ELSE name1 || postcode1
      END
  )
  SELECT 
    g.ids as customer_ids,
    ARRAY(SELECT name FROM customers WHERE id = ANY(g.ids) ORDER BY created_at) as names,
    ARRAY(SELECT COALESCE(email, '') FROM customers WHERE id = ANY(g.ids) ORDER BY created_at) as emails,
    ARRAY(SELECT COALESCE(phone, '') FROM customers WHERE id = ANY(g.ids) ORDER BY created_at) as phones,
    ARRAY(SELECT COALESCE(postcode, '') FROM customers WHERE id = ANY(g.ids) ORDER BY created_at) as postcodes,
    ARRAY(SELECT data_source FROM customers WHERE id = ANY(g.ids) ORDER BY created_at) as data_sources,
    g.reason as match_reason,
    g.confidence
  FROM grouped g
  ORDER BY g.confidence DESC;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION merge_customers(
  primary_customer_id uuid,
  duplicate_customer_ids uuid[]
)
RETURNS void AS $$
BEGIN
  UPDATE invoices
  SET customer_id = primary_customer_id
  WHERE customer_id = ANY(duplicate_customer_ids);
  
  UPDATE sales_orders
  SET customer_id = primary_customer_id
  WHERE customer_id = ANY(duplicate_customer_ids);
  
  DELETE FROM customers
  WHERE id = ANY(duplicate_customer_ids);
END;
$$ LANGUAGE plpgsql;