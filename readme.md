# MIS5007 · Phân tích điều kiện tham quan tại Việt Nam

Đồ án Dữ liệu lớn của nhóm 10 kết hợp thời tiết, chất lượng không khí và sự kiện thiên tai để đánh giá 100 điểm du lịch. Các notebook chạy PySpark trên Google Colab, đọc và ghi dữ liệu trên Google Drive. Dashboard cho phép xem cảnh báo theo giờ, so sánh điểm đến theo ngày và tìm địa điểm thay thế cùng loại hình.

**Để tái lập kết quả đi kèm repo, giữ nguyên `data/raw/` và chạy lần lượt `01 → 02 → 03`.** Dữ liệu có sẵn từ 01/01/2026 đến 15/12/2026. Quy trình này không cần khóa API.

| Mục đích | Sau khi chuẩn bị Drive và Colab |
| --- | --- |
| Xem ngay dashboard với dữ liệu đã xử lý | Mở `03`, chạy ô đầu tiên rồi ô cuối cùng |
| Tạo lại các bảng, báo cáo đối soát và dashboard từ dữ liệu gốc | Chạy toàn bộ `01`, sau đó `02`, cuối cùng `03` |
| Thu thập thêm dữ liệu từ API | Đọc [phần cập nhật dữ liệu](#cap-nhat), sau đó chạy `00 → 01 → 02 → 03` trên bản sao |

## 1. Đặt dự án trên Google Drive

1. Giải nén bản tải từ Drive nếu cần. Tìm thư mục `MIS5007_Tourism_BigData` chứa trực tiếp `notebooks/`, `data/` và `dashboard/`.
2. Trong **Drive của tôi** (My Drive), tạo thư mục `DuLieuLon_Nhom10`. Tải cả thư mục `MIS5007_Tourism_BigData` vào trong đó và chờ đồng bộ xong. Bỏ qua lớp thư mục có hậu tố ngày giờ do Drive tạo khi tải xuống.
3. Dùng bản sao có quyền ghi. Các notebook `01–03` ghi đè các bảng và báo cáo tương ứng trong lần chạy trước. Muốn giữ kết quả gốc để so sánh, lưu một bản riêng ngoài đường dẫn chạy.

Cả bốn notebook và ô mở dashboard đều dùng đường dẫn cố định sau khi kết nối Drive.

```text
/content/drive/MyDrive/DuLieuLon_Nhom10/MIS5007_Tourism_BigData/
├── notebooks/          4 notebook Colab, đánh số 00–03
├── dashboard/          index.html, style.css, dashboard.js
├── data/
│   ├── raw/            CSV và JSON nguồn
│   ├── quarantine/     Các dòng không đạt quy tắc kiểm tra
│   ├── silver/         Các bảng đã kiểm tra và hai bảng tích hợp
│   └── gold/           Cảnh báo, xếp hạng và khuyến nghị    
└── logs/             Báo cáo đối soát và ảnh biểu đồ có sẵn
```

Các đường dẫn kết thúc bằng `.parquet` trong dự án là **thư mục Spark**. Giữ nguyên các thư mục con `province=...` và tệp `part-*`. Khi đọc bằng Spark, truyền đường dẫn đến cả thư mục bảng để Spark nhận diện cột phân vùng.

## 2. Chuẩn bị Google Colab

Trong Drive, mở tệp `.ipynb` bằng **Mở bằng → Google Colaboratory**. Dùng môi trường Python 3 với CPU. Khi ô `drive.mount(...)` yêu cầu cấp quyền, chọn tài khoản chứa bản sao dự án.

Các notebook dùng Spark `local[*]`, múi giờ `Asia/Ho_Chi_Minh` và 4 phân vùng khi shuffle. Kết quả lưu trong notebook `01` ghi nhận **Spark 4.0.5**. Ô đầu của `01` cài `pyspark pyarrow pandas` nhưng không cố định phiên bản. Các notebook `02` và `03` nhập PySpark ngay ở ô đầu.

Để dùng đúng phiên bản Spark của lần chạy mẫu, chạy lệnh sau trong một ô tạm **trước khi nhập PySpark ở mỗi phiên Colab mới**, kể cả khi chỉ mở dashboard. Sau đó chạy các ô gốc theo hướng dẫn bên dưới. Có thể dùng bản sao notebook cho các ô tạm.

```python
%pip install -q pyspark==4.0.5 pyarrow pandas matplotlib seaborn
```

Nếu Colab yêu cầu khởi động lại phiên sau khi cài, khởi động lại rồi chạy từ ô đầu của notebook. Các phiên chia sẻ tệp qua Drive. Biến Python, phiên Spark và các gói vừa cài có thể khác nhau giữa các notebook.

## 3. Tái lập từ dữ liệu có sẵn

### Bước 1 · Kiểm tra dữ liệu đầu vào

Mở [01_Data_Ingestion_and_Profiling.ipynb](notebooks/01_Data_Ingestion_and_Profiling.ipynb) và chọn **Runtime → Run all**. Notebook đọc 8 bảng CSV theo lược đồ khai báo trước và thống kê thêm các tệp JSON của GDACS. Bảng dưới lấy số liệu từ báo cáo đối soát đi kèm repo.

| Đường dẫn tương đối trong `data/raw/` | Đầu vào | Hợp lệ | Tách riêng |
| --- | ---: | ---: | ---: |
| `destinations.csv` | 100 | 100 | 0 |
| `AirQuality_Data/OpenAQ/OpenAQ_Stations.csv` | 485 | 485 | 0 |
| `AirQuality_Data/OpenAQ/OpenAQ_Sensors.csv` | 1.481 | 1.481 | 0 |
| `AirQuality_Data/OpenAQ/OpenAQ_Measurements.csv` | 65.399 | 0 | 65.399 |
| `AirQuality_Data/OpenMeteo/OpenMeteo_AirQuality_All.csv` | 837.600 | 679.680 | 157.920 |
| `OpenMeteo_Data/OPEN_METEO_DAILY_2026.csv` | 34.900 | 34.900 | 0 |
| `OpenMeteo_Data/OPEN_METEO_HOURLY_2026.csv` | 837.600 | 837.600 | 0 |
| `gdacs_data/GDACS_Vietnam_2026.csv` | 1 | 1 | 0 |

Giữ cả `gdacs_data/*.json` để ô thống kê đọc được 50 bản ghi JSON. Bước tích hợp dùng bảng Việt Nam đã kiểm tra từ `GDACS_Vietnam_2026.csv`.

Khi ô cuối hoàn tất, kiểm tra 8 dòng trong `logs/reconciliation_step1_2/part-*.csv`. Mỗi dòng phải có `reconciliation_check = PASS`, nghĩa là **đầu vào = hợp lệ + tách riêng**. Các bảng hợp lệ nằm trong `data/silver/validated_*.parquet`. Xem cột `error_reason` trong `data/quarantine/err_*.parquet` để biết lý do từng dòng bị loại.

Hai đặc điểm của dữ liệu gốc ảnh hưởng trực tiếp đến kết quả.

- **OpenAQ** có các dòng đo dài 21 hoặc 25 trường, trong khi notebook áp dụng một lược đồ 25 trường theo vị trí. Mẫu lỗi trong `01` cho thấy `value` được đọc thành `NULL`. Lần chạy lưu sẵn không có phép đo OpenAQ hợp lệ. Số dòng OpenAQ sau khi tổng hợp ở `02` bằng 0 và dữ liệu không khí trong kết quả đến từ mô hình Open-Meteo.
- **Open-Meteo Air Quality** có 157.920 dòng ghi thời gian dạng `2026-01-01 00:00:00`. Notebook đọc theo mẫu `yyyy-MM-dd'T'HH:mm`, ví dụ `2026-01-01T00:00`. Số dòng khác định dạng khớp với số dòng bị tách riêng. Vì bước sau chỉ giữ các thời điểm ghép được dữ liệu, một số ngày có ít hơn 100 điểm được chấm.

### Bước 2 · Tích hợp bằng PySpark

Chờ `01` ghi xong rồi mở [02_PySpark_ETL_and_Integration.ipynb](notebooks/02_PySpark_ETL_and_Integration.ipynb) và chạy tất cả các ô.

Notebook ghép thời tiết với chất lượng không khí theo `destination_id` và thời gian. Khi có dữ liệu phù hợp, quy trình ưu tiên phép đo từ trạm OpenAQ trong phạm vi 15 km, sau đó dùng giá trị Open-Meteo cho các chỉ số còn thiếu. Bảng ngày bổ sung cảnh báo GDACS khi ngày phân tích nằm trong thời gian diễn ra sự kiện và khoảng cách đến sự kiện không quá 400 km.

Đối chiếu số dòng in ở ô cuối trước khi chuyển sang `03`.

| Bảng dưới `data/silver/` | Mỗi dòng biểu diễn | Số dòng mẫu |
| --- | --- | ---: |
| `silver_tourism_env_hourly.parquet/` | Một điểm đến trong một giờ | 679.680 |
| `silver_tourism_env_daily.parquet/` | Một điểm đến trong một ngày | 28.320 |

### Bước 3 · Tính điểm và xuất kết quả

Mở [03_Analytics_and_Recommendation_Output.ipynb](notebooks/03_Analytics_and_Recommendation_Output.ipynb) và chạy tất cả các ô. Ô áp chót in kế hoạch thực thi Spark, báo cáo đối soát và ví dụ ngày 02/07/2026. Ô cuối khởi động dashboard.

| Kết quả dưới `data/gold/` | Nội dung | Số dòng mẫu |
| --- | --- | ---: |
| `gold_hourly_alerts.parquet/` | Cờ cảnh báo và nhãn theo giờ | 679.680 |
| `gold_hourly_profile_csv/part-*.csv` | Thống kê theo khu vực, loại hình và giờ trong ngày | 1.368 |
| `gold_destination_recommendations.parquet/` | Điểm, mức rủi ro, xếp hạng và gợi ý theo ngày | 28.320 |
| `gold_recommendations_csv/part-*.csv` | Bản CSV của bảng khuyến nghị dùng cho dashboard | 28.320 |

Trong [reconciliation_silver_to_gold.csv](logs/reconciliation_silver_to_gold.csv), cả hai dòng phải có `status = PASS`. Số dòng Silver và Gold phải bằng nhau ở từng cấp giờ và ngày. Spark tạo tên `part-*` mới mỗi lần ghi. Hãy so sánh số dòng và nội dung theo khóa, không dựa vào tên tệp hay thứ tự dòng.

## 4. Mở và kiểm tra dashboard

Nếu đã chạy toàn bộ `03`, dùng liên kết ở ô cuối. Nếu chỉ muốn xem kết quả có sẵn, chuẩn bị phiên Colab như mục 2 rồi chạy **ô đầu tiên và ô cuối cùng** của `03`. Ô đầu kết nối Drive và tạo `spark`. Ô cuối đọc danh mục điểm đến, CSV khuyến nghị Gold, hai bảng Silver và ba tệp trong [dashboard/](dashboard/).

1. Chờ ô cuối báo đã nạp **28.320 dòng ngày, 100 điểm danh mục, 100 điểm có dữ liệu giờ và 1 sự kiện thiên tai**.
2. Nhấn **Bấm vào đây để mở Dashboard MIS5007 (Tab mới)**. Giữ phiên Colab hoạt động trong lúc xem. Máy chủ trong phiên dùng cổng `8050`, chèn dữ liệu vào HTML và phục vụ dữ liệu giờ khi chọn điểm. Mở trực tiếp `index.html` sẽ thiếu dữ liệu.
3. Chọn **02/07/2026**, giữ **Tất cả khu vực**, chọn **Du lịch núi**. Tìm **Ruộng bậc thang Mù Cang Chải** trong bảng xếp hạng. Dữ liệu mẫu cho điểm **30/100**, mức **Rủi ro cao** và đề xuất **Thung lũng Mường Hoa** cách **55,8 km**, đạt **75/100**.
4. Chọn điểm ở phần thời tiết để xem theo giờ hoặc theo ngày trong 7 ngày. Dùng **Tải CSV** để lấy bảng xếp hạng theo bộ lọc.

### Cách đọc điểm và cảnh báo

- **Theo giờ**, các cờ được bật khi PM2.5 > 35 µg/m³, UV ≥ 8, mưa > 2 mm hoặc gió giật > 40 km/h.
- **Theo ngày**, điểm bắt đầu từ 100, trừ điểm do thiên tai, mưa/gió, PM2.5 và nhiệt độ cực đoan, thấp nhất là 0. Điểm từ 80 được xếp *An toàn*, từ 55 đến dưới 80 là *Thận trọng*, dưới 55 là *Rủi ro cao*. Đây là tiêu chí của đồ án áp dụng trên dữ liệu đã thu thập.
- **Xếp hạng** được tính theo ngày và loại hình, ưu tiên điểm cao rồi đến PM2.5 trung bình thấp. Điểm thay thế phải khác điểm đang xem, cùng ngày, cùng loại hình, đạt ít nhất 55 điểm và cách tối đa 150 km theo tọa độ.

<a id="cap-nhat"></a>
## 5. Cập nhật dữ liệu từ API (tùy chọn)

Chỉ chạy [00_Thu_Thap_Du_Lieu.ipynb](notebooks/00_Thu_Thap_Du_Lieu.ipynb) khi muốn cập nhật dữ liệu. Notebook cần kết nối Internet, `pandas`, `requests` và danh mục [destinations.csv](data/raw/destinations.csv). Giữ nguyên tên, thứ tự cột và tọa độ trong danh mục.

**Lưu ý** — Ô OpenAQ có khóa API để thấy dữ liệu. Nhập khóa khi được hỏi.

```python
import os
from getpass import getpass

os.environ["OPENAQ_API_KEY"] = getpass("OpenAQ API key: ").strip()
assert os.environ["OPENAQ_API_KEY"], "Cần nhập khóa OpenAQ của bạn"
```

Chạy các ô của `00` theo thứ tự. Notebook lấy ngày hiện tại theo giờ Việt Nam, đọc mốc thời gian ở cuối các CSV và gọi Open-Meteo, OpenAQ v3, GDACS. Nếu không tìm thấy mốc, ngày bắt đầu mặc định là 01/01 của năm đang chạy. Tên tệp thời tiết và GDACS vẫn chứa `2026` cố định trong mã.

Notebook có thể nối thêm dòng vào CSV, ghi lại danh sách trạm và cảm biến, cập nhật JSON. Kiểm tra các thông báo lỗi theo nguồn và đủ tệp ở mục 3 trước khi chạy lại `01 → 02 → 03`. Sau khi cập nhật, số dòng và điểm có thể thay đổi.

## 6. Xử lý lỗi thường gặp

| Hiện tượng | Cách kiểm tra |
| --- | --- |
| `FileNotFoundError` hoặc `PATH_NOT_FOUND` | Kiểm tra tài khoản Drive, đường dẫn ở mục 1 và thư mục lồng thêm sau giải nén. Nếu thiếu bảng Silver, chạy lại bước tạo bảng đó. |
| `No module named 'pyspark'` hoặc `spark is not defined` | Cài thư viện trong chính phiên đang mở theo mục 2 rồi chạy lại các ô khởi tạo của notebook. |
| Dashboard thiếu CSV hoặc hiện dữ liệu cũ | Kiểm tra `data/gold/gold_recommendations_csv/`. Ô cuối đọc mọi tệp `.csv` trong thư mục này. Giữ bản sao lưu bên ngoài và chạy lại ô cuối sau khi tạo Gold mới. |
| Liên kết dashboard không mở được | Cho phép trình duyệt mở tab mới. Nếu máy chủ vẫn chạy, thử ô tạm bên dưới trong cùng phiên `03`. Nếu phiên đã ngắt, chạy lại ô đầu và ô cuối. |
| Bản đồ trống nhưng bảng có dữ liệu | Kiểm tra kết nối của trình duyệt tới `unpkg.com` để tải Leaflet và `tile.openstreetmap.org` để tải bản đồ nền. |

Mở dashboard ngay trong notebook khi trình duyệt chặn tab mới bằng lệnh sau.

```python
from google.colab import output

output.serve_kernel_port_as_iframe(8050, height=800)
```
