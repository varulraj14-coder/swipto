import { BadRequestException, Controller, Get, Module, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/auth.decorators';
import { LocationService } from './location.service';

@ApiTags('Location & Geocoding')
@Controller('location')
export class LocationController {
  constructor(private readonly locationService: LocationService) {}

  @Public()
  @Get('config')
  @ApiOperation({ summary: 'Public non-secret Geoapify configuration status' })
  config() {
    return { success: true, ...this.locationService.getPublicConfig() };
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('autocomplete')
  @ApiOperation({ summary: 'India-restricted Geoapify address autocomplete (min 3 characters)' })
  async autocomplete(
    @Query('q') q?: string,
    @Query('lat') latStr?: string,
    @Query('lng') lngStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const query = String(q ?? '').trim();
    if (query.length < 3) {
      throw new BadRequestException('Please enter at least 3 characters to search addresses.');
    }
    const lat = latStr !== undefined && latStr !== '' ? Number(latStr) : undefined;
    const lng = lngStr !== undefined && lngStr !== '' ? Number(lngStr) : undefined;
    const limit = limitStr !== undefined && limitStr !== '' ? Number(limitStr) : 6;
    if (lat !== undefined && (!Number.isFinite(lat) || lat < -90 || lat > 90)) {
      throw new BadRequestException('Invalid latitude parameter.');
    }
    if (lng !== undefined && (!Number.isFinite(lng) || lng < -180 || lng > 180)) {
      throw new BadRequestException('Invalid longitude parameter.');
    }
    const res = await this.locationService.autocomplete({ query, lat, lng, limit });
    return { success: true, ...res };
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('geocode')
  @ApiOperation({ summary: 'India-restricted Geoapify forward geocoding' })
  async geocode(
    @Query('q') q?: string,
    @Query('lat') latStr?: string,
    @Query('lng') lngStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const query = String(q ?? '').trim();
    if (query.length < 3) {
      throw new BadRequestException('Please enter at least 3 characters to search addresses.');
    }
    const lat = latStr !== undefined && latStr !== '' ? Number(latStr) : undefined;
    const lng = lngStr !== undefined && lngStr !== '' ? Number(lngStr) : undefined;
    const limit = limitStr !== undefined && limitStr !== '' ? Number(limitStr) : 5;
    const res = await this.locationService.geocode({ query, lat, lng, limit });
    return { success: true, ...res };
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('reverse')
  @ApiOperation({ summary: 'Geoapify reverse geocode (preserves exact input lat/lng)' })
  async reverse(@Query('lat') latStr?: string, @Query('lng') lngStr?: string) {
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (
      latStr === undefined ||
      lngStr === undefined ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      throw new BadRequestException('Valid latitude (-90..90) and longitude (-180..180) are required.');
    }
    const res = await this.locationService.reverse(lat, lng);
    return { success: true, ...res };
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('route')
  @ApiOperation({ summary: 'Geoapify road-based route calculation (cached, rate-limited)' })
  async route(
    @Query('fromLat') fromLatStr?: string,
    @Query('fromLng') fromLngStr?: string,
    @Query('toLat') toLatStr?: string,
    @Query('toLng') toLngStr?: string,
    @Query('mode') mode?: 'drive' | 'motorcycle' | 'scooter' | 'bicycle',
  ) {
    const fromLat = Number(fromLatStr);
    const fromLng = Number(fromLngStr);
    const toLat = Number(toLatStr);
    const toLng = Number(toLngStr);
    const valid =
      fromLatStr !== undefined &&
      fromLngStr !== undefined &&
      toLatStr !== undefined &&
      toLngStr !== undefined &&
      Number.isFinite(fromLat) &&
      Number.isFinite(fromLng) &&
      Number.isFinite(toLat) &&
      Number.isFinite(toLng) &&
      fromLat >= -90 &&
      fromLat <= 90 &&
      toLat >= -90 &&
      toLat <= 90 &&
      fromLng >= -180 &&
      fromLng <= 180 &&
      toLng >= -180 &&
      toLng <= 180;
    if (!valid) {
      throw new BadRequestException('Valid origin and destination coordinates are required.');
    }
    const safeMode =
      mode === 'drive' || mode === 'motorcycle' || mode === 'scooter' || mode === 'bicycle'
        ? mode
        : 'motorcycle';
    const res = await this.locationService.route({ fromLat, fromLng, toLat, toLng, mode: safeMode });
    return { success: true, ...res };
  }
}

@Module({
  controllers: [LocationController],
  providers: [LocationService],
  exports: [LocationService],
})
export class LocationModule {}
