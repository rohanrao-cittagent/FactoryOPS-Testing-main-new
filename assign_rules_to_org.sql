-- Assign all rules to MTECHPVT organization
USE energy_rule_db;

UPDATE rules 
SET tenant_id = 'MTECHPVT' 
WHERE tenant_id IS NULL;

SELECT 'Rules assigned to MTECHPVT:' as info;
SELECT tenant_id, COUNT(*) as total_rules FROM rules GROUP BY tenant_id;
