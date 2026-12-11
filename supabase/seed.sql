-- Reference directory only. CampusRelay does not seed accounts or community posts.
begin;
insert into public.topics (slug,name) values
  ('visas','Visas & immigration'),
  ('housing','Housing'),
  ('admissions','Admissions'),
  ('finances','Money & scholarships'),
  ('campus-life','Campus life'),
  ('getting-settled','Getting settled')
on conflict (slug) do update set name=excluded.name;
insert into public.universities (slug,name,location,website) values
  ('inti','INTI International University','Nilai, Negeri Sembilan','https://newinti.edu.my/campuses/inti-international-university/'),
  ('taylors','Taylor’s University','Subang Jaya, Selangor','https://university.taylors.edu.my/en.html'),
  ('sunway','Sunway University','Bandar Sunway, Selangor','https://sunwayuniversity.edu.my/'),
  ('apu','Asia Pacific University','Bukit Jalil, Kuala Lumpur','https://www.apu.edu.my/'),
  ('monash','Monash University Malaysia','Bandar Sunway, Selangor','https://www.monash.edu.my/'),
  ('um','Universiti Malaya','Kuala Lumpur','https://www.um.edu.my/'),
  ('ucsi','UCSI University','Cheras, Kuala Lumpur','https://www.ucsiuniversity.edu.my/')
on conflict (slug) do update set name=excluded.name, location=excluded.location, website=excluded.website;
insert into public.official_resources (slug,provider,name,description,url,checked_on) values
  ('emgs-faq','Education Malaysia Global Services','Study in Malaysia FAQ','Official answers to common questions about studying in Malaysia.','https://educationmalaysia.gov.my/get-in-touch/faq','2026-12-11'),
  ('emgs-visa','Education Malaysia Global Services','Student visa portal','Find student pass information and application services.','https://visa.educationmalaysia.gov.my/','2026-12-11'),
  ('immigration','Immigration Department of Malaysia','Malaysia Immigration','Official Malaysian immigration information and services.','https://www.imi.gov.my/index.php/en/','2026-12-11'),
  ('experience','Education Malaysia Global Services','Experience Education Malaysia','Government-linked pre-arrival and post-arrival student services.','https://experience.educationmalaysia.gov.my/','2026-12-11'),
  ('mqr','Malaysian Qualifications Agency','Malaysian Qualifications Register','Look up accredited qualifications and programmes.','https://www2.mqa.gov.my/mqr/','2026-12-11'),
  ('rai-study','MyGovernment Malaysia','Study in Malaysia on MyGovernment','Government information and digital services for international students.','https://rai.malaysia.gov.my/study','2026-12-11')
on conflict (slug) do update set provider=excluded.provider, name=excluded.name, description=excluded.description, url=excluded.url, checked_on=excluded.checked_on;
commit;
