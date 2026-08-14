import { useSiteData } from "../context/SiteDataContext";

export function AdminDashboard() {
  const { vehicles, services } = useSiteData();
  return (
    <section>
      <div className="flex justify-between items-end mb-[30px]">
        <div>
          <h1 className="text-[40px] mb-[5px]">Dashboard</h1>
          <p className="m-0 text-[#67716c] text-[12px]">
            Manage Savari website content from one place.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-[15px] mb-[30px] max-md:grid-cols-2 max-sm:grid-cols-1 max-sm:gap-[8px]">
        {[
          [vehicles.length, "Total Vehicles"],
          [services.length, "Total Services"],
          // [reviews.length, "Testimonials"],
          ["+91 98765 43210", "Contact Number"],
        ].map((x) => (
          <article
            key={x[1]}
            className="bg-white p-[22px] max-sm:p-[15px] rounded"
          >
            <span className="block text-[11px] text-[#67716c] my-[4px_0_16px] mt-[4px] mb-[16px]">
              {x[1]}
            </span>
            <b className="block font-['Playfair_Display',serif] font-medium text-[29px] max-sm:text-[23px] text-center">
              {x[0]}
            </b>
            {/* <small className="block text-[10px] text-[#347656]">
              Website content
            </small> */}
          </article>
        ))}
      </div>
      <div className="bg-white p-[23px] overflow-auto max-md:p-[16px]">
        <h2 className="text-[25px] flex justify-between">Content management</h2>
        <table>
          <tbody>
            {[
              "Hero content & statistics",
              "Why Choose Us",
              "Fleet and featured vehicle",
              "Services & booking process",
              "Testimonials",
              "Footer and site settings",
            ].map((x) => (
              <tr key={x}>
                <td className="text-[11px] py-[16px] border-b border-[#eee]">
                  <b>{x}</b>
                </td>
                <td className="text-[11px] py-[16px] border-b border-[#eee]">
                  Ready to edit
                </td>
                <td className="text-[11px] py-[16px] border-b border-[#eee]">
                  <span className="px-[8px] py-[5px] rounded-xl text-[9px] bg-[#e4f1e8] text-[#318154]">
                    Active
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
