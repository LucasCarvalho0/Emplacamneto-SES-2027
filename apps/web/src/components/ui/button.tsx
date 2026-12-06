import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const variants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:translate-y-px motion-safe:hover:-translate-y-0.5',
  {
    variants: {
      variant: {
        default: 'bg-gradient-to-b from-blue-700 to-brand text-white shadow-md shadow-blue-950/15 hover:from-blue-600 hover:to-brand-dark hover:shadow-lg hover:shadow-blue-950/20',
        outline: 'border border-blue-200 bg-white text-brand shadow-sm hover:border-blue-300 hover:bg-blue-50 hover:shadow-md',
        ghost: 'hover:bg-blue-50 hover:text-brand',
        danger: 'bg-gradient-to-b from-red-600 to-red-700 text-white shadow-sm shadow-red-900/15 hover:from-red-500 hover:to-red-700 hover:shadow-md',
        success: 'bg-gradient-to-b from-emerald-600 to-emerald-700 text-white shadow-sm shadow-emerald-900/15 hover:from-emerald-500 hover:to-emerald-700 hover:shadow-md',
      },
      size: { default: 'h-10 px-4', sm: 'h-10 px-3 text-xs', lg: 'h-14 px-6 text-lg', icon: 'h-11 w-11' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof variants> { asChild?: boolean }
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, ...p }, ref) => {
  const C = asChild ? Slot : 'button';
  return <C ref={ref} className={cn(variants({ variant, size }), className)} {...p} />;
});
Button.displayName = 'Button';
