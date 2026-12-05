import 'dotenv/config';
import { supabase } from './server/supabase';
const { data, error } = await supabase.from('notifications').select('user_id, dedup_key, created_at').like('dedup_key', 'relance_%').order('created_at', { ascending: false }).limit(20);
console.log(error?.message || data);
