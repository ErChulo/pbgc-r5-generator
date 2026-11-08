import type { Meta, StoryObj } from '@storybook/react';
import { HeaderForm } from './HeaderForm';
import { DEMO_R5_JSON } from '@pbgc/module-1-r5';

const meta: Meta<typeof HeaderForm> = {
  title: 'R5/HeaderForm',
  component: HeaderForm,
};
export default meta;
type Story = StoryObj<typeof HeaderForm>;

export const DemoPlan: Story = {
  args: { data: DEMO_R5_JSON, onChange: () => {} },
};
