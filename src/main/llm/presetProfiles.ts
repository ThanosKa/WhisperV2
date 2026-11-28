// WhisperAPP names its prompt profiles `<preset>_<job>`: `sales_analysis` for the Listen analysis,
// `sales_next` for an Ask intent. This is the one map from a Listen preset id to that `<preset>`
// part; the analysis (summaryService) and Ask's routing (askRouting) both use it.

export type ProfilePreset = 'meeting' | 'sales' | 'recruiting' | 'customer_support' | 'school';

/** The profile family of a default preset; any other preset (custom, `meetings`, none) uses the meeting profiles. */
export function profilePresetOf({ presetId }: { presetId: string | null }): ProfilePreset {
    switch (presetId) {
        case 'sales':
            return 'sales';
        case 'recruiting':
            return 'recruiting';
        case 'customer-support':
            return 'customer_support';
        case 'school':
            return 'school';
        default:
            return 'meeting';
    }
}
