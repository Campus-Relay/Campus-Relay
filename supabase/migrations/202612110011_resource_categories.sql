begin;

alter table public.official_resources add column category text not null default 'visas'
  check (category in ('visas','housing','transport'));

insert into public.official_resources (slug,provider,name,description,url,category,checked_on) values
  ('propertyguru','PropertyGuru Malaysia','PropertyGuru Malaysia','Browse whole-unit rentals and compare neighbourhoods, commute distance, and asking prices.','https://www.propertyguru.com.my/property-for-rent','housing','2026-12-12'),
  ('iproperty','iProperty Malaysia','iProperty','Search by location and property type, with separate room-only and whole-unit listings.','https://www.iproperty.com.my/property-for-rent','housing','2026-12-12'),
  ('speedhome','SPEEDHOME','SPEEDHOME','Compare rooms and homes. Check eligibility, fees and tenancy terms before choosing a deposit option.','https://speedhome.com/en','housing','2026-12-12'),
  ('ibilik','iBilik','iBilik','Find rooms, shared accommodation and short stays. Check house rules and what is included before booking.','https://www.ibilik.com/','housing','2026-12-12'),
  ('mudah-rent','Mudah.my','Mudah.my','Browse rental classifieds across Malaysia and confirm the listing, landlord and viewing arrangements directly.','https://www.mudah.my/malaysia/properties-for-rent','housing','2026-12-12'),
  ('gocar','GoCar Malaysia','GoCar Malaysia','Explore hourly or daily car sharing and check licence, pickup and return requirements before booking.','https://www.gocar.my/en','transport','2026-12-12'),
  ('klook-car-rentals','Klook','Klook Car Rentals','Compare rental providers in Kuala Lumpur. Read the supplier’s deposit, insurance and licence conditions.','https://www.klook.com/en-MY/car-rentals/city/49-kuala-lumpur-car-rentals/','transport','2026-12-12'),
  ('grab-transport','Grab Malaysia','Grab Malaysia','Check available ride options and estimate an airport-to-campus trip before you arrive.','https://www.grab.com/my/transport/','transport','2026-12-12'),
  ('socar','SOCAR Malaysia','SOCAR Malaysia','Malaysian car sharing has ended. Use the provider site for account and refund support.','https://www.socar.my/','transport','2026-12-12'),
  ('trevo','TREVO Malaysia','TREVO','New Malaysian bookings have stopped. Use the provider site for existing trips and refund support.','https://trevo.my/','transport','2026-12-12')
on conflict (slug) do nothing;

create function public.relay_admin_save_resource(key_value text, name_value text, provider_value text, url_value text, description_value text, category_value text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if category_value is null or category_value not in ('visas','housing','transport') then
    raise exception 'Select a resource category';
  end if;
  perform public.relay_admin_directory('resource',key_value,'save',name_value,provider_value,url_value,description_value);
  update public.official_resources set category=category_value where slug=key_value;
end $$;
revoke execute on function public.relay_admin_save_resource(text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.relay_admin_save_resource(text,text,text,text,text,text) to authenticated;

commit;
