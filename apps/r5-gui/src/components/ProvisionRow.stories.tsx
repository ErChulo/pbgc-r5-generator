import type { Meta, StoryObj } from '@storybook/react';
import { ProvisionRow } from './ProvisionRow';
import { DEMO_R5_JSON } from '@pbgc/module-1-r5';

const meta: Meta<typeof ProvisionRow> = {
  title: 'R5/ProvisionRow',
  component: ProvisionRow,
};
export default meta;
type Story = StoryObj<typeof ProvisionRow>;

export const Present: Story = {
  args: {
    n: 19,
    field: 'accruedBenefitFormula',
    question: 'What is the accrued benefit formula under the plan?',
    answer: DEMO_R5_JSON.provisions.accruedBenefitFormula,
    decision: 'pending',
    onDecision: () => {},
    onEdit: () => {},
  },
};

export const Ambiguous: Story = {
  args: {
    n: 38,
    field: 'earlyRetirementAdjustment',
    question: 'How the plan calculates the Early Retirement Adjustment?',
    answer: DEMO_R5_JSON.provisions.earlyRetirementAdjustment,
    decision: 'pending',
    onDecision: () => {},
    onEdit: () => {},
  },
};

export const NotApplicable: Story = {
  args: {
    n: 26,
    field: 'cashBalanceInitialBalance',
    question: 'If the plan is a Cash-Balance plan, what is the Initial Account Balance in the plan?',
    answer: DEMO_R5_JSON.provisions.cashBalanceInitialBalance,
    decision: 'approved',
    onDecision: () => {},
    onEdit: () => {},
  },
};
