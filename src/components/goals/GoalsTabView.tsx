import { GOAL_YEAR } from '@/lib/yearGoals';
import { ChecklistModuleView } from '../modules/ChecklistModuleView';
import { SegmentedModulesView } from '../modules/SegmentedModulesView';
import { YearGoalsView } from './YearGoalsView';

export function GoalsTabView() {
  return (
    <SegmentedModulesView
      accent="goals"
      sections={[
        { name: 'Year Goals', label: String(GOAL_YEAR), render: () => <YearGoalsView /> },
        {
          name: 'Long-Term Goals',
          label: 'Long-term',
          render: () => <ChecklistModuleView moduleName="Long-Term Goals" />,
        },
      ]}
    />
  );
}
