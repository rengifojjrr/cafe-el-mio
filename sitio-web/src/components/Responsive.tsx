// Cada página dibuja su diseño móvil por debajo de 768 px y el de escritorio desde 768 px, con los
// mismos datos y el mismo comportamiento (la cesta y los formularios son compartidos).
export function Responsive({ mobile, desktop }: { mobile: React.ReactNode; desktop: React.ReactNode }) {
  return (
    <>
      <div className="md:hidden" data-layout="mobile">
        {mobile}
      </div>
      <div className="hidden md:block" data-layout="desktop">
        {desktop}
      </div>
    </>
  );
}
