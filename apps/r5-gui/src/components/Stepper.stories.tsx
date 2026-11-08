import type { Meta, StoryObj } from '@storybook/react';
import { Stepper } from './Stepper';

const meta: Meta<typeof Stepper> = {
  title: 'R5/Stepper',
  component: Stepper,
  parameters: { layout: 'padded' },
};
export default meta;
type Story = StoryObj<typeof Stepper>;

const base = [
  { label: 'Upload', done: true },
  { label: 'Scrape', done: true },
  { label: 'Review', done: false },
  { label: 'Generate', done: false },
  { label: 'Download', done: false },
];

export const OnReviewStep: Story = {
  args: { steps: base, current: 2, onGoTo: () => {} },
};

export const LockedGenerate: Story = {
  args: {
    steps: [
      { label: 'Upload', done: true },
      { label: 'Scrape', done: true },
      { label: 'Review', done: false, lockedReason: '12 of the 61 items still need review (approve, edit, or mark N/A).' },
      { label: 'Generate', done: false, lockedReason: '12 of the 61 items still need review (approve, edit, or mark N/A).' },
      { label: 'Download', done: false, lockedReason: 'Generate the document first.' },
    ],
    current: 2,
    onGoTo: () => {},
  },
};

export const AllDone: Story = {
  args: {
    steps: base.map((s) => ({ ...s, done: true })),
    current: 4,
    onGoTo: () => {},
  },
};
