import type { Meta, StoryObj } from '@storybook/react';
import { GenerateButton } from './GenerateButton';

const meta: Meta<typeof GenerateButton> = {
  title: 'R5/GenerateButton',
  component: GenerateButton,
};
export default meta;
type Story = StoryObj<typeof GenerateButton>;

export const Locked: Story = {
  args: {
    disabled: true,
    reason: '12 of the 61 items still need review (approve, edit, or mark N/A).',
    onGenerate: () => {},
  },
};

export const Ready: Story = {
  args: { disabled: false, reason: null, onGenerate: () => {} },
};
