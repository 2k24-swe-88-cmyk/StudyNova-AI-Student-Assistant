# StudyNova — setup guide (Roman Urdu)

## Pehle project run karein
1. ZIP extract karein aur StudyNova folder open karein.
2. Computer mein Node.js 22 ya newer installed hona chahiye.
3. Folder ke andar terminal open karke `npm run dev` likhein.
4. Browser mein http://localhost:5173 open karein.

Abhi Local demo mode mein website ka dashboard, assignments, notes, flashcards, timer aur export work karte hain. Demo chatbot sirf sample guidance deta hai.

## Supabase manually connect karein
1. Supabase.com par project create karein.
2. SQL Editor mein supabase/schema.sql ki poori query copy karke run karein.
3. Project URL aur public anon/publishable key copy karein.
4. public/config.js mein supabaseUrl aur supabaseAnonKey ke khaali values replace karein.
5. Authentication mein Email login enable karein. Site URL/redirect configuration sahi set karein.
6. Website refresh karke sign up/sign in karein; confirmation enabled ho to email verify karein.

## OpenRouter manually connect karein
1. OpenRouter.ai par API key create karein aur supported model ka exact ID copy karein.
2. .env.example ko copy karke .dev.vars naam rakhein (project root mein).
3. Usmein SUPABASE_URL, SUPABASE_ANON_KEY, OPENROUTER_API_KEY aur OPENROUTER_MODEL fill karein.
4. Server Ctrl+C se band karke npm run dev dobara run karein.
5. Supabase account se login karein aur AI Tutor mein sawal poochein.

OpenRouter private key kabhi public/config.js ya GitHub mein upload nahi karni. Supabase service-role key ki bhi zaroorat nahi hai.

## GitHub manually upload karein
README.md mein diye gaye Git commands follow karein. Git status zaroor check karein ke .dev.vars stage nahi hui.

## Cloudflare Pages manually deploy karein
1. Cloudflare Pages mein GitHub repository connect karein.
2. Framework preset None, output directory public, build command blank ya npm run check.
3. Production environment variables mein upar wali chaar values set karein; OpenRouter key ko secret rakhein.
4. Deploy karein, phir public website URL Supabase Authentication URL configuration mein add karein.
5. Live URL se login, record create/edit/delete aur AI Tutor ko test karein.

Assignment ke final submission ke liye ASSIGNMENT-REPORT.md mein apna naam, roll number, GitHub URL aur live deployment URL add karein. README.md ki verification checklist complete karein. Real cloud login aur OpenRouter response credentials connect karne ke baad hi verify honge.
