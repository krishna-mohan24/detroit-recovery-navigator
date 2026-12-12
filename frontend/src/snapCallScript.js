// SPEC § SNAP call script rules: fixed template from her reviewed SNAP fields, never adds facts or promises approval
export function snapCallScript(claim) {
  const v = Object.fromEntries((claim.forms?.snap ?? []).map(f => [f.key, f.value]))
  const hasFoodList = claim.facts?.food_items?.length > 0
  return [
    v.full_name ? `Hi, my name is ${v.full_name}.` : 'Hi, I get SNAP benefits.',
    v.snap_case_number ? `My SNAP case number is ${v.snap_case_number}.` : "I don't have my case number with me.",
    v.address && `I live at ${v.address}.`,
    "I'm calling to ask for food replacement. A storm power outage spoiled my food.",
    v.outage_start && v.power_restored
      ? `The power went out on ${v.outage_start} and came back on ${v.power_restored}${v.outage_hours ? `, about ${v.outage_hours} hours` : ''}.`
      : v.outage_hours ? `My power was out for about ${v.outage_hours} hours.` : 'I can tell you when my power went out.',
    v.food_total && `I lost about ${v.food_total} worth of food.`,
    hasFoodList && 'I have a list of the food I lost.',
    v.outage_proof === 'Yes' ? 'I also have proof of the outage from DTE.' : 'I can get proof of the outage from DTE.',
    'Can you help me file this? Thank you.',
  ].filter(Boolean).join(' ')
}
