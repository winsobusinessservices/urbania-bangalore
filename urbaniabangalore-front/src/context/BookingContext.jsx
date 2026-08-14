import { createContext, useContext, useState } from 'react';

const BookingContext = createContext();

export function BookingProvider({ children }) {
  const [booking, setBooking] = useState({
    trip: 'Round trip',
    from: 'Bangalore',
    to: '',
    date: '',
    time: '09:00',
    returnDate: '',
    guests: '6',
    vehicleType: 'Premium'
  });
  
  const [vehicle, setVehicle] = useState(null);
  
  return (
    <BookingContext.Provider value={{ booking, setBooking, vehicle, setVehicle }}>
      {children}
    </BookingContext.Provider>
  );
}

export const useBooking = () => useContext(BookingContext);
