import type { Meta, StoryObj } from '@storybook/react';
import { HelpCentre, Tour, Welcome } from './Onboarding';

const meta: Meta<typeof Welcome> = {
  title: 'R5/Onboarding',
  component: Welcome,
};
export default meta;

export const WelcomeScreen: StoryObj<typeof Welcome> = {
  args: { onTour: () => {}, onSkip: () => {} },
};

export const TourCard: StoryObj<typeof Tour> = {
  args: { onClose: () => {} },
};

export const HelpCentreScreen: StoryObj<typeof HelpCentre> = {
  args: { onTour: () => {}, onClose: () => {} },
};
