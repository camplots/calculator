import * as React from 'react';
import * as SliderPrimitive from '@radix-ui/react-slider';
import { cn } from '@project/components/lib/utils';

/**
 * Deliberate slider: only the thumb can be grabbed (taps/swipes on the track are ignored),
 * so scrolling past a slider never nudges its value. Page can still scroll vertically over it.
 */
export const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>
>(({ className, onPointerDown, ...props }, ref) => (
  <SliderPrimitive.Root
    ref={ref}
    className={cn(
      'group relative flex w-full h-8 touch-pan-y select-none items-center data-[disabled]:opacity-50 data-[disabled]:cursor-not-allowed',
      className,
    )}
    onPointerDown={(e) => {
      onPointerDown?.(e);
      const target = e.target as HTMLElement;
      // Block jump-to-click on the track; drags must start on the thumb.
      if (!target.closest('[role="slider"]')) e.preventDefault();
    }}
    {...props}
  >
    <SliderPrimitive.Track className="slider-track relative h-2.5 w-full grow overflow-hidden rounded-full">
      <SliderPrimitive.Range className="slider-range absolute h-full rounded-full transition-[width] duration-75" />
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb className="slider-thumb relative block h-6 w-6 touch-none cursor-grab rounded-full transition-[transform,box-shadow] duration-150 ease-out hover:scale-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40 active:cursor-grabbing active:scale-110 before:absolute before:-inset-2 before:rounded-full before:content-['']" />
  </SliderPrimitive.Root>
));
Slider.displayName = 'TouchSlider';
