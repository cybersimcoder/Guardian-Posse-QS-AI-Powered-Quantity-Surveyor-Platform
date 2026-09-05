import { fireEvent } from '@testing-library/react';
export const clickTab = (tab) => {
  fireEvent.pointerDown(tab);
  fireEvent.mouseDown(tab);
  fireEvent.click(tab);
}
