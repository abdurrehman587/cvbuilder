import { supabase } from '../components/Supabase/supabase';

export const CV_PARSER_SETTINGS_ID = 'default';
export const CV_PARSER_CORRECTIONS_LIMIT = 4000;

const missingTable = (error) => {
  const message = `${error?.message || ''} ${error?.details || ''} ${error?.code || ''}`;
  return /cv_parser_settings|schema cache|does not exist|42P01|PGRST205/i.test(message);
};

export function formatCvParserSettingsError(error) {
  if (missingTable(error)) {
    return 'The corrections table is not in the database yet. In the Supabase SQL editor, run src/components/Supabase/cv_parser_settings.sql, then save again.';
  }
  return error?.message || 'Could not save the corrections.';
}

export async function loadCvParserCorrections() {
  try {
    const { data, error } = await supabase
      .from('cv_parser_settings')
      .select('corrections, updated_at')
      .eq('id', CV_PARSER_SETTINGS_ID)
      .maybeSingle();

    if (error) {
      return { corrections: '', updatedAt: null, error };
    }

    return {
      corrections: String(data?.corrections || '').slice(0, CV_PARSER_CORRECTIONS_LIMIT),
      updatedAt: data?.updated_at || null,
      error: null,
    };
  } catch (error) {
    return { corrections: '', updatedAt: null, error };
  }
}

export async function saveCvParserCorrections(corrections, userId) {
  const text = String(corrections || '').slice(0, CV_PARSER_CORRECTIONS_LIMIT);
  const { error } = await supabase
    .from('cv_parser_settings')
    .upsert({
      id: CV_PARSER_SETTINGS_ID,
      corrections: text,
      updated_at: new Date().toISOString(),
      updated_by: userId || null,
    }, { onConflict: 'id' });

  if (error) throw error;
  return text;
}
